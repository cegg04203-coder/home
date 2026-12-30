const FEEDBACK_TOPIC = 'villa150/global_feedback/list';
const FEEDBACK_CACHE_KEY = 'villa150_feedback_cache_v1';
const MAX_FEEDBACK_ITEMS = 50;
const FEEDBACK_BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker-cn.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
];

export type FeedbackTag = 'idea' | 'bug' | 'ux';

export interface FeedbackItem {
  id: string;
  tag: FeedbackTag;
  content: string;
  author: string;
  contact?: string;
  floor?: string;
  createdAt: number;
}

export interface FeedbackSnapshot {
  items: FeedbackItem[];
  connected: boolean;
  statusText: string;
}

export interface FeedbackCallbacks {
  onUpdate: (snap: FeedbackSnapshot) => void;
  onToast: (msg: string) => void;
}

export const FEEDBACK_TAG_META: Record<
  FeedbackTag,
  { label: string; icon: string; issuePrefix: string }
> = {
  idea: { label: '新玩法脑洞', icon: '✨', issuePrefix: '[新玩法脑洞]' },
  bug: { label: 'Bug 反馈', icon: '🐛', issuePrefix: '[Bug反馈]' },
  ux: { label: '画面/体验建议', icon: '🎨', issuePrefix: '[画面体验建议]' },
};

function sanitizeItems(raw: unknown): FeedbackItem[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: FeedbackItem[] = [];
  for (const x of raw) {
    if (!x || typeof x !== 'object') continue;
    const o = x as Record<string, unknown>;
    const id = typeof o.id === 'string' && o.id.trim() ? o.id.trim() : '';
    const content = typeof o.content === 'string' ? o.content.trim().slice(0, 400) : '';
    if (!id || !content || seen.has(id)) continue;
    seen.add(id);
    const tag: FeedbackTag =
      o.tag === 'idea' || o.tag === 'bug' || o.tag === 'ux' ? o.tag : 'idea';
    out.push({
      id,
      tag,
      content,
      author: typeof o.author === 'string' && o.author.trim() ? o.author.trim().slice(0, 24) : '暖木住客',
      contact: typeof o.contact === 'string' && o.contact.trim() ? o.contact.trim().slice(0, 48) : undefined,
      floor: typeof o.floor === 'string' ? o.floor.slice(0, 16) : undefined,
      createdAt: typeof o.createdAt === 'number' && Number.isFinite(o.createdAt) ? o.createdAt : Date.now(),
    });
  }
  out.sort((a, b) => b.createdAt - a.createdAt);
  return out.slice(0, MAX_FEEDBACK_ITEMS);
}

function loadCachedFeedback(): FeedbackItem[] {
  try {
    const raw = localStorage.getItem(FEEDBACK_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return sanitizeItems(Array.isArray(parsed) ? parsed : parsed?.items);
  } catch {
    return [];
  }
}

function saveCachedFeedback(items: FeedbackItem[]): void {
  try {
    localStorage.setItem(FEEDBACK_CACHE_KEY, JSON.stringify(items.slice(0, MAX_FEEDBACK_ITEMS)));
  } catch {
    // ignore quota errors
  }
}

export function buildGitHubIssueUrl(
  tag: FeedbackTag,
  content: string,
  author: string,
  contact: string,
  floorLabel: string
): string {
  const meta = FEEDBACK_TAG_META[tag];
  const cleanContent = content.trim();
  const titleSnippet = cleanContent
    ? cleanContent.replace(/\s+/g, ' ').slice(0, 36)
    : '玩家体验建议';
  const title = `${meta.issuePrefix} ${titleSnippet}`;
  const bodyLines = [
    `### 反馈分类`,
    `${meta.icon} ${meta.label}`,
    '',
    `### 详细建议 / 问题描述`,
    cleanContent || '（请在此补充你的想法或复现步骤）',
    '',
    `### 玩家信息`,
    `- 昵称：${author.trim() || '匿名住客'}`,
    ...(contact.trim() ? [`- 联系方式：${contact.trim()}`] : []),
    `- 当前位置：${floorLabel || '1F'}`,
    `- 提交来源：150㎡ 暖木大别墅游戏内建议箱`,
  ];
  const params = new URLSearchParams({
    title,
    body: bodyLines.join('\n'),
  });
  return `https://github.com/cegg04203-coder/home/issues/new?${params.toString()}`;
}

export class VillaFeedbackBox {
  private cb: FeedbackCallbacks;
  private client: ReturnType<NonNullable<typeof window.mqtt>['connect']> | null = null;
  private brokerIdx = 0;
  private items: FeedbackItem[] = loadCachedFeedback();
  private connected = false;
  private statusText = '点击建议箱时自动连接实时建议池';
  private pendingItems: FeedbackItem[] = [];
  private receivedInitialRetain = false;
  private pendingPublishTimer: number | null = null;

  constructor(cb: FeedbackCallbacks) {
    this.cb = cb;
  }

  public getSnapshot(): FeedbackSnapshot {
    return {
      items: this.items,
      connected: this.connected,
      statusText: this.statusText,
    };
  }

  public ensureConnected(): void {
    if (this.client) return;
    this.connect(0);
  }

  public submit(
    tag: FeedbackTag,
    rawContent: string,
    rawAuthor: string,
    rawContact: string,
    floorLabel: string
  ): boolean {
    const content = rawContent.trim().slice(0, 400);
    if (!content) {
      this.cb.onToast('请先写下你的想法或反馈内容哦～');
      return false;
    }

    const item: FeedbackItem = {
      id: `fb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tag,
      content,
      author: rawAuthor.trim().slice(0, 24) || '暖木住客',
      contact: rawContact.trim().slice(0, 48) || undefined,
      floor: floorLabel.slice(0, 16),
      createdAt: Date.now(),
    };

    this.items = this.mergeLists([item], this.items);
    saveCachedFeedback(this.items);
    this.pendingItems.push(item);

    if (!this.client) {
      this.connect(0);
    } else if (this.connected) {
      this.schedulePublishMerged();
    }

    this.statusText = this.connected
      ? `🟢 正在同步至全服建议池（共 ${this.items.length} 条）...`
      : '📡 正在连接实时建议池并发送...';
    this.emit();
    return true;
  }

  public exportJson(): void {
    const payload = {
      exportedAt: new Date().toISOString(),
      source: 'villa150/global_feedback/list',
      count: this.items.length,
      items: this.items,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const d = new Date();
    const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    a.href = url;
    a.download = `villa150-feedback-${stamp}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    this.cb.onToast(`⬇️ 已导出 ${this.items.length} 条玩家建议 JSON 文件！`);
  }

  public async copyAllAsText(): Promise<void> {
    if (this.items.length === 0) {
      this.cb.onToast('建议墙暂时还是空的哦～');
      return;
    }
    const lines = this.items.map((item, idx) => {
      const m = FEEDBACK_TAG_META[item.tag];
      const dt = new Date(item.createdAt);
      const timeStr = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')} ${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
      const contactStr = item.contact ? ` (${item.contact})` : '';
      return `${idx + 1}. ${m.issuePrefix} ${item.content}\n   — ${item.author}${contactStr} · ${timeStr}`;
    });
    try {
      await navigator.clipboard.writeText(lines.join('\n\n'));
      this.cb.onToast(`📋 已复制全部 ${this.items.length} 条玩家建议到剪贴板！`);
    } catch {
      this.cb.onToast('浏览器限制剪贴板写入，可点击「导出 JSON」保存全部建议');
    }
  }

  private mergeLists(a: FeedbackItem[], b: FeedbackItem[]): FeedbackItem[] {
    return sanitizeItems([...a, ...b]);
  }

  private connect(brokerIdx: number): void {
    const mqttLib = window.mqtt;
    if (!mqttLib || typeof mqttLib.connect !== 'function') {
      this.connected = false;
      this.statusText = '⚠️ MQTT 暂未就绪（本地已保存，可直接提 GitHub Issue）';
      this.emit();
      return;
    }

    this.teardownClient();
    this.brokerIdx = brokerIdx % FEEDBACK_BROKERS.length;
    this.receivedInitialRetain = false;
    this.statusText = '⏳ 正在连接实时建议池...';
    this.emit();

    const clientId = `villa150_fb_${Math.random().toString(36).slice(2, 10)}`;
    const client = mqttLib.connect(FEEDBACK_BROKERS[this.brokerIdx], {
      clientId,
      clean: true,
      keepalive: 25,
      reconnectPeriod: 2500,
      connectTimeout: 6500,
    });
    this.client = client;

    client.on('connect', () => {
      if (this.client !== client) return;
      this.connected = true;
      this.statusText = `🟢 已连接实时建议池（共 ${this.items.length} 条）`;
      this.emit();

      client.subscribe(FEEDBACK_TOPIC, { qos: 1 }, (err) => {
        if (err || this.client !== client) return;
        // Wait briefly for retained message before flushing any queued submission so we merge cleanly!
        if (this.pendingItems.length > 0) {
          this.schedulePublishMerged(650);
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
      this.connected = false;
      this.statusText = '📡 实时建议池网络波动，重连中...';
      this.emit();
    });

    client.on('message', (topic, payloadRaw) => {
      if (this.client !== client || String(topic) !== FEEDBACK_TOPIC) return;
      const text = typeof payloadRaw === 'string' ? payloadRaw : String(payloadRaw ?? '');
      if (!text.trim()) return;
      try {
        const parsed = JSON.parse(text);
        const remoteItems = sanitizeItems(Array.isArray(parsed) ? parsed : parsed?.items);
        this.receivedInitialRetain = true;
        this.items = this.mergeLists(this.pendingItems, this.mergeLists(remoteItems, this.items));
        saveCachedFeedback(this.items);
        this.statusText = `🟢 实时建议池已同步（共 ${this.items.length} 条）`;
        this.emit();

        if (this.pendingItems.length > 0) {
          this.schedulePublishMerged(80);
        }
      } catch {
        // ignore malformed payload
      }
    });
  }

  private schedulePublishMerged(delayMs = 120): void {
    if (this.pendingPublishTimer !== null) {
      clearTimeout(this.pendingPublishTimer);
    }
    this.pendingPublishTimer = window.setTimeout(() => {
      this.pendingPublishTimer = null;
      this.publishNow();
    }, this.receivedInitialRetain ? Math.min(delayMs, 100) : delayMs);
  }

  private publishNow(): void {
    if (!this.client?.connected) return;
    const payload = JSON.stringify({
      version: 1,
      updatedAt: Date.now(),
      items: this.items.slice(0, MAX_FEEDBACK_ITEMS),
    });
    this.client.publish(FEEDBACK_TOPIC, payload, { qos: 1, retain: true }, (err) => {
      if (err) {
        this.statusText = '⚠️ 提交遇到网络波动，稍后重试或点击 GitHub 提 Issue';
        this.emit();
        return;
      }
      this.pendingItems = [];
      this.statusText = `🟢 建议已实时同步全服（共 ${this.items.length} 条）`;
      this.emit();
      this.cb.onToast('📮 建议已发送并同步至玩家建议墙，感谢你的灵感！');
    });
  }

  private emit(): void {
    this.cb.onUpdate(this.getSnapshot());
  }

  private teardownClient(): void {
    if (this.pendingPublishTimer !== null) {
      clearTimeout(this.pendingPublishTimer);
      this.pendingPublishTimer = null;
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
