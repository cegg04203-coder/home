import type { PersistedSave } from '../types';
import {
  loadCloudSaveConfig,
  sanitizeSave,
  saveCloudSaveConfig,
  type CloudSaveConfig,
} from './storage';

const CLOUD_BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker-cn.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
];

const AUTO_UPLOAD_DEBOUNCE_MS = 2500;

export interface CloudStatusSnapshot {
  enabled: boolean;
  secretKey: string;
  state: 'off' | 'connecting' | 'syncing' | 'synced' | 'queued' | 'error';
  text: string;
  lastSyncedAt: number;
}

export interface CloudSaveCallbacks {
  getLocalSave: () => PersistedSave;
  onCloudSaveRestored: (save: PersistedSave, manual: boolean) => void;
  onStatusChange: (status: CloudStatusSnapshot) => void;
  onToast: (msg: string) => void;
}

export function buildCloudSaveTopic(secretKey: string): string {
  return `villa150/cloud_save/${encodeURIComponent(secretKey.trim().toLowerCase())}`;
}

function formatHm(ts: number): string {
  if (!ts) return '';
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export class VillaCloudSave {
  private cb: CloudSaveCallbacks;
  private cfg: CloudSaveConfig;
  private client: ReturnType<NonNullable<typeof window.mqtt>['connect']> | null = null;
  private brokerIdx = 0;
  private subscribedTopic = '';
  private debounceTimer: number | null = null;
  private pendingUploadSave: PersistedSave | null = null;
  private lastUploadedAt = 0;
  private forcePullPending = false;
  private forcePullTimeout: number | null = null;
  private status: CloudStatusSnapshot;

  constructor(cb: CloudSaveCallbacks) {
    this.cb = cb;
    this.cfg = loadCloudSaveConfig();
    this.status = {
      enabled: this.cfg.enabled,
      secretKey: this.cfg.secretKey,
      state: this.cfg.enabled && this.cfg.secretKey ? 'connecting' : 'off',
      text:
        this.cfg.enabled && this.cfg.secretKey
          ? '⏳ 正在连接云端暗号频道...'
          : '未开启云端自动同步（本地存档已开启兜底）',
      lastSyncedAt: this.cfg.lastSyncedAt,
    };

    window.addEventListener('online', () => {
      if (this.cfg.enabled && this.cfg.secretKey) {
        if (!this.client?.connected) {
          this.connect();
        } else if (this.pendingUploadSave) {
          this.publishNow(this.pendingUploadSave, false);
        }
      }
    });

    if (this.cfg.enabled && this.cfg.secretKey) {
      this.connect();
    }
  }

  public getStatus(): CloudStatusSnapshot {
    return this.status;
  }

  public configure(enabled: boolean, secretKey: string): void {
    const cleanKey = secretKey.trim().slice(0, 48);
    const keyChanged = cleanKey.toLowerCase() !== this.cfg.secretKey.toLowerCase();
    const enabledChanged = enabled !== this.cfg.enabled;
    this.cfg = {
      ...this.cfg,
      enabled,
      secretKey: cleanKey,
    };
    saveCloudSaveConfig(this.cfg);

    if (!enabled || !cleanKey) {
      this.teardown();
      this.emitStatus({
        enabled,
        secretKey: cleanKey,
        state: 'off',
        text: enabled ? '请填写云端暗号后再启用自动同步' : '已关闭云端自动同步（本地存档兜底中）',
      });
      return;
    }

    if (keyChanged || enabledChanged || !this.client?.connected) {
      this.connect();
    }
  }

  public scheduleAutoUpload(save: PersistedSave): void {
    if (!this.cfg.enabled || !this.cfg.secretKey) return;
    const stamped: PersistedSave = { ...save, updatedAt: save.updatedAt || Date.now() };
    this.pendingUploadSave = stamped;

    if (this.debounceTimer !== null) {
      clearTimeout(this.debounceTimer);
    }
    this.emitStatus({
      state: 'syncing',
      text: '⏳ 检测到新改动，正在准备同步到云端...',
    });
    this.debounceTimer = window.setTimeout(() => {
      this.debounceTimer = null;
      if (this.pendingUploadSave) {
        this.publishNow(this.pendingUploadSave, false);
      }
    }, AUTO_UPLOAD_DEBOUNCE_MS);
  }

  public forceUploadNow(save: PersistedSave): void {
    if (!this.cfg.secretKey) {
      this.cb.onToast('请先输入云端暗号后再上传存档～');
      return;
    }
    if (!this.cfg.enabled) {
      this.configure(true, this.cfg.secretKey);
    }
    const stamped: PersistedSave = { ...save, updatedAt: Date.now() };
    this.pendingUploadSave = stamped;
    if (this.debounceTimer !== null) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    if (!this.client?.connected) {
      this.emitStatus({
        state: 'queued',
        text: '📡 云端连接中，已排队等待立即上传...',
      });
      this.connect();
      return;
    }
    this.publishNow(stamped, true);
  }

  public forcePullNow(): void {
    if (!this.cfg.secretKey) {
      this.cb.onToast('请先输入云端暗号后再从云端恢复～');
      return;
    }
    if (!this.cfg.enabled) {
      this.configure(true, this.cfg.secretKey);
    }
    this.forcePullPending = true;
    if (this.forcePullTimeout !== null) clearTimeout(this.forcePullTimeout);
    this.forcePullTimeout = window.setTimeout(() => {
      if (this.forcePullPending) {
        this.forcePullPending = false;
        this.emitStatus({
          state: 'synced',
          text: this.cfg.lastSyncedAt
            ? `☁️ 该暗号下暂无更新云端存档 · ${formatHm(this.cfg.lastSyncedAt)}`
            : '☁️ 该暗号下暂未找到云端存档，可先点击上传',
        });
        this.cb.onToast('该云端暗号下暂未发现已保存的存档，可先点击「强制上传」备份当前进度～');
      }
    }, 3500);

    this.emitStatus({
      state: 'syncing',
      text: '⏳ 正在从云端拉取暗号存档...',
    });

    if (!this.client?.connected) {
      this.connect();
      return;
    }
    const topic = buildCloudSaveTopic(this.cfg.secretKey);
    this.client.subscribe(topic, { qos: 1 });
  }

  private connect(brokerIdx = 0): void {
    const mqttLib = window.mqtt;
    if (!mqttLib || typeof mqttLib.connect !== 'function') {
      this.emitStatus({
        state: 'error',
        text: '⚠️ MQTT 客户端未就绪，本地存档已保存',
      });
      return;
    }
    if (!this.cfg.enabled || !this.cfg.secretKey) return;

    this.teardown();
    this.brokerIdx = brokerIdx % CLOUD_BROKERS.length;
    const topic = buildCloudSaveTopic(this.cfg.secretKey);
    const clientId = `villa150_cs_${Math.random().toString(36).slice(2, 10)}`;

    this.emitStatus({
      enabled: true,
      secretKey: this.cfg.secretKey,
      state: 'connecting',
      text: '⏳ 正在连接云端暗号频道...',
    });

    const client = mqttLib.connect(CLOUD_BROKERS[this.brokerIdx], {
      clientId,
      clean: true,
      keepalive: 20,
      reconnectPeriod: 2000,
      connectTimeout: 6500,
    });
    this.client = client;

    client.on('connect', () => {
      if (this.client !== client) return;
      this.subscribedTopic = topic;
      client.subscribe(topic, { qos: 1 }, (err) => {
        if (err || this.client !== client) return;
        if (this.pendingUploadSave) {
          this.publishNow(this.pendingUploadSave, false);
        } else {
          this.emitStatus({
            state: 'synced',
            text: this.cfg.lastSyncedAt
              ? `☁️ 已自动同步 · ${formatHm(this.cfg.lastSyncedAt)}`
              : '☁️ 云端暗号已就绪，修改后自动备份',
          });
        }
      });
    });

    client.on('error', () => {
      if (this.client !== client) return;
      if (!client.connected && this.brokerIdx === 0) {
        this.connect(1);
      }
    });

    client.on('offline', () => {
      if (this.client !== client) return;
      this.emitStatus({
        state: 'queued',
        text: '📡 网络波动，恢复后自动补传云端存档',
      });
    });

    client.on('message', (msgTopic, payloadRaw) => {
      if (this.client !== client || String(msgTopic) !== this.subscribedTopic) return;
      const rawText = typeof payloadRaw === 'string' ? payloadRaw : String(payloadRaw ?? '');
      if (!rawText.trim()) return;
      this.handleIncomingCloudPayload(rawText);
    });
  }

  private handleIncomingCloudPayload(rawText: string): void {
    try {
      const parsed = JSON.parse(rawText) as Partial<PersistedSave>;
      if (!parsed || typeof parsed !== 'object') return;
      const cloudSave = sanitizeSave(parsed);
      const cloudUpdatedAt = typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0;
      const isManualPull = this.forcePullPending;

      if (this.forcePullPending) {
        this.forcePullPending = false;
        if (this.forcePullTimeout !== null) {
          clearTimeout(this.forcePullTimeout);
          this.forcePullTimeout = null;
        }
      }

      if (!isManualPull && cloudUpdatedAt > 0 && cloudUpdatedAt === this.lastUploadedAt) {
        return;
      }

      const localUpdatedAt = this.cb.getLocalSave().updatedAt ?? 0;
      if (isManualPull || cloudUpdatedAt > localUpdatedAt) {
        const syncedAt = Date.now();
        this.cfg.lastSyncedAt = syncedAt;
        saveCloudSaveConfig(this.cfg);
        this.cb.onCloudSaveRestored({ ...cloudSave, updatedAt: cloudUpdatedAt || syncedAt }, isManualPull);
        this.emitStatus({
          state: 'synced',
          lastSyncedAt: syncedAt,
          text: `☁️ 已从云端同步恢复 · ${formatHm(syncedAt)}`,
        });
      }
    } catch {
      // Ignore malformed cloud payload
    }
  }

  private publishNow(save: PersistedSave, manual: boolean): void {
    if (!this.client?.connected || !this.cfg.secretKey) {
      this.pendingUploadSave = save;
      this.emitStatus({
        state: 'queued',
        text: '📡 等待网络恢复后自动补传...',
      });
      return;
    }

    const topic = buildCloudSaveTopic(this.cfg.secretKey);
    const ts = save.updatedAt || Date.now();
    this.lastUploadedAt = ts;
    const compactPayload = JSON.stringify({ ...save, updatedAt: ts });

    this.client.publish(topic, compactPayload, { qos: 1, retain: true }, (err) => {
      if (err) {
        this.pendingUploadSave = save;
        this.emitStatus({
          state: 'queued',
          text: '⚠️ 云端上传波动，稍后自动重试...',
        });
        return;
      }
      this.pendingUploadSave = null;
      const syncedAt = Date.now();
      this.cfg.lastSyncedAt = syncedAt;
      saveCloudSaveConfig(this.cfg);
      this.emitStatus({
        state: 'synced',
        lastSyncedAt: syncedAt,
        text: `☁️ 已自动同步 · ${formatHm(syncedAt)}`,
      });
      if (manual) {
        this.cb.onToast(`☁️ 已将当前存档强制上传至暗号「${this.cfg.secretKey}」！`);
      }
    });
  }

  private emitStatus(patch: Partial<CloudStatusSnapshot>): void {
    this.status = { ...this.status, ...patch };
    this.cb.onStatusChange(this.status);
  }

  private teardown(): void {
    if (this.debounceTimer !== null) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    if (this.forcePullTimeout !== null) {
      clearTimeout(this.forcePullTimeout);
      this.forcePullTimeout = null;
    }
    if (this.client) {
      const old = this.client;
      this.client = null;
      try {
        old.end(true);
      } catch {
        // ignore
      }
    }
  }
}
