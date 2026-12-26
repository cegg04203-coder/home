import { getAppLang, PARTY_TEXT, tx } from '../i18n';
import { TabletopLounge } from '../ui/tabletopLounge';

export type WordSyncSlot = 'host' | 'guest';
export type WordSyncPhase = 'lobby' | 'playing' | 'revealed' | 'matched';

export interface WordSyncRoundEntry {
  roundNo: number;
  hostWord: string;
  guestWord: string;
  hostName: string;
  guestName: string;
  matchedBy: 'auto' | 'manual' | null;
  at: number;
}

export type WordSyncMsg =
  | {
      k: 'start';
      gameId: string;
      starterName: string;
      bestRounds: number | null;
    }
  | {
      k: 'lock';
      gameId: string;
      round: number;
      roundNo: number;
      slot: WordSyncSlot;
      senderName: string;
    }
  | {
      k: 'reveal_word';
      gameId: string;
      round: number;
      roundNo: number;
      slot: WordSyncSlot;
      word: string;
      senderName: string;
    }
  | {
      k: 'agree_same';
      gameId: string;
      round: number;
      roundNo: number;
      slot: WordSyncSlot;
      senderName: string;
    }
  | {
      k: 'sync_req';
      gameId: string;
      round: number;
      roundNo: number;
      slot: WordSyncSlot;
    }
  | {
      k: 'best_record';
      bestRounds: number;
      byName: string;
    }
  | {
      k: 'exit';
      gameId: string | null;
      byName: string;
    };

export interface WordSyncHooks {
  getRole: () => 'solo' | 'host' | 'guest';
  isConnected: () => boolean;
  /** 是否处于网络重连宽限期（保留联机态，不切单人 AI） */
  isReconnecting?: () => boolean;
  /** 是否处于逻辑联机会话内（含重连宽限期） */
  isSessionLive?: () => boolean;
  getLocalName: () => string;
  getPartnerName: () => string;
  sendPacket: (msg: WordSyncMsg) => void;
  onToast: (msg: string) => void;
  onPlayPop: (pitch?: number) => void;
  onPlayCelebration: () => void;
  onCelebrationBurst: () => void;
  onSystemChat: (text: string, celebration?: boolean) => void;
}

const BEST_ROUNDS_KEY = 'villa_150_word_sync_best';

const SOLO_PARTNER_WORDS_ZH = [
  '小猫', '咖啡', '温暖', '阳光', '草莓', '晚风', '拥抱', '月亮', '雨天', '面包',
  '海边', '星星', '火锅', '沙发', '电影', '蛋糕', '微风', '猫咪', '早餐', '晚安',
];
const SOLO_PARTNER_WORDS_ID = [
  'Kucing', 'Kopi', 'Hangat', 'Matahari', 'Stroberi', 'Angin', 'Peluk', 'Bulan', 'Hujan', 'Roti',
  'Pantai', 'Bintang', 'Sup', 'Sofa', 'Film', 'Kue', 'Senja', 'Tidur', 'Sarapan', 'Malam',
];

/**
 * Normalize a word for automatic matching and duplicate checking:
 * - trims leading/trailing whitespace
 * - removes punctuation (ASCII + Unicode/CJK symbols)
 * - collapses internal spaces
 * - lowercases Latin letters
 */
export function normalizeWordForSync(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\p{P}\p{S}]+/gu, '')
    .replace(/\s+/g, '');
}

function loadBestRounds(): number | null {
  try {
    const raw = localStorage.getItem(BEST_ROUNDS_KEY);
    if (!raw) return null;
    const n = Number.parseInt(raw, 10);
    return Number.isFinite(n) && n >= 1 ? n : null;
  } catch {
    return null;
  }
}

function saveBestRounds(rounds: number): void {
  try {
    localStorage.setItem(BEST_ROUNDS_KEY, String(rounds));
  } catch {
    // ignore storage quota errors
  }
}

interface ActiveSyncState {
  gameId: string;
  /** 本局是否在联机状态下开局：为 true 时严禁中途切入单人 AI 模式 */
  startedOnline: boolean;
  phase: WordSyncPhase;
  roundNo: number;
  // Current round locking state (anti-cheat: plaintext word stays local until both locked!)
  myLocked: boolean;
  partnerLocked: boolean;
  myWord: string;
  partnerWord: string | null;
  myRevealSentForRound: number;
  // Manual bilingual/synonym agreement state for current revealed round
  myAgreedSame: boolean;
  partnerAgreedSame: boolean;
  // Full convergence ladder history
  history: WordSyncRoundEntry[];
  // UI flags
  justRevealed: boolean;
  inputWarning: string;
  matchedBy: 'auto' | 'manual' | null;
  bestRounds: number | null;
  isNewBest: boolean;
  confettiActive: boolean;
}

export class WordSyncManager {
  private hooks: WordSyncHooks;
  private lounge: TabletopLounge;
  private cardEl: HTMLDivElement;
  private confettiEl: HTMLDivElement;
  private isOpen = false;
  private state: ActiveSyncState;
  private flipTimer: number | null = null;
  private soloTimer: number | null = null;
  private confettiTimer: number | null = null;

  constructor(hooks: WordSyncHooks) {
    this.hooks = hooks;
    this.state = this.createEmptyState();

    this.lounge = new TabletopLounge({
      id: 'word-sync-modal',
      title: `🧠 ${tx('心电感应 · 词频同频', 'Word Sync · Sinkron Pikiran')}`,
      perspective: 'flat',
      extraClass: 'tl-wordsync',
      onExit: () => this.close(),
    });

    this.confettiEl = document.createElement('div');
    this.confettiEl.className = 'ws-confetti-layer';
    this.lounge.overlay.appendChild(this.confettiEl);

    this.cardEl = document.createElement('div');
    this.cardEl.className = 'tl-lounge-panel';
    this.lounge.boardSlotEl.appendChild(this.cardEl);
  }

  private createEmptyState(): ActiveSyncState {
    return {
      gameId: '',
      startedOnline: false,
      phase: 'lobby',
      roundNo: 1,
      myLocked: false,
      partnerLocked: false,
      myWord: '',
      partnerWord: null,
      myRevealSentForRound: 0,
      myAgreedSame: false,
      partnerAgreedSame: false,
      history: [],
      justRevealed: false,
      inputWarning: '',
      matchedBy: null,
      bestRounds: loadBestRounds(),
      isNewBest: false,
      confettiActive: false,
    };
  }

  private getMySlot(): WordSyncSlot {
    return this.hooks.getRole() === 'guest' ? 'guest' : 'host';
  }

  private isOnline(): boolean {
    return this.hooks.isConnected() && this.hooks.getRole() !== 'solo';
  }

  private isMultiplayerMatch(): boolean {
    return this.state.startedOnline;
  }

  public isActiveMatch(): boolean {
    return this.state.phase === 'playing' || this.state.phase === 'revealed';
  }

  /** 轻量状态快照：供 1v1 retain 恢复与重连后检测「思考中…」卡顿 */
  public getSyncSnapshot(): {
    gameId: string;
    phase: WordSyncPhase;
    roundNo: number;
    myLocked: boolean;
    partnerLocked: boolean;
  } | null {
    if (!this.state.gameId || this.state.phase === 'lobby') return null;
    return {
      gameId: this.state.gameId,
      phase: this.state.phase,
      roundNo: this.state.roundNo,
      myLocked: this.state.myLocked,
      partnerLocked: this.state.partnerLocked,
    };
  }

  /** 外部网络状态变化时刷新顶部连接状态徽章（不打断用户输入） */
  public refreshConnectionState(): void {
    if (!this.isOpen) return;
    const subEl = this.lounge.topCenterEl.querySelector<HTMLElement>('.ws-subtitle');
    if (subEl) {
      subEl.innerHTML = this.renderSubtitleHtml();
    }
  }

  /** 断线重连恢复后自动补发本轮己方状态（若已锁定则重发锁定/亮词标记），避免一端永远停在「思考中…」 */
  public resyncOnReconnect(): void {
    const s = this.state;
    if (!s.startedOnline || !s.gameId || s.phase === 'lobby' || s.phase === 'matched') {
      this.refreshConnectionState();
      return;
    }
    const slot = this.getMySlot();
    const senderName = this.hooks.getLocalName();
    if (s.phase === 'playing') {
      if (s.myLocked) {
        this.hooks.sendPacket({
          k: 'lock',
          gameId: s.gameId,
          round: s.roundNo,
          roundNo: s.roundNo,
          slot,
          senderName,
        });
        if (s.partnerLocked && s.myWord) {
          this.sendRevealWordIfReady(true);
        }
      } else {
        this.hooks.sendPacket({
          k: 'sync_req',
          gameId: s.gameId,
          round: s.roundNo,
          roundNo: s.roundNo,
          slot,
        });
      }
    } else if (s.phase === 'revealed') {
      if (s.myWord) {
        this.hooks.sendPacket({
          k: 'reveal_word',
          gameId: s.gameId,
          round: s.roundNo,
          roundNo: s.roundNo,
          slot,
          word: s.myWord,
          senderName,
        });
      }
      if (s.myAgreedSame) {
        this.hooks.sendPacket({
          k: 'agree_same',
          gameId: s.gameId,
          round: s.roundNo,
          roundNo: s.roundNo,
          slot,
          senderName,
        });
      }
    }
    this.refreshConnectionState();
  }

  public get openState(): boolean {
    return this.isOpen;
  }

  public open(): void {
    this.isOpen = true;
    this.lounge.open();
    this.render();
  }

  public close(): void {
    this.isOpen = false;
    this.clearTimers();
    this.confettiEl.innerHTML = '';
    this.lounge.close();
  }

  public refreshLanguage(): void {
    this.lounge.setTitle(`🧠 ${tx('心电感应 · 词频同频', 'Word Sync · Sinkron Pikiran')}`);
    this.lounge.refreshLabels();
    if (this.isOpen) this.render();
  }

  private escape(raw: string): string {
    return raw
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  private clearTimers(): void {
    if (this.flipTimer !== null) {
      window.clearTimeout(this.flipTimer);
      this.flipTimer = null;
    }
    if (this.soloTimer !== null) {
      window.clearTimeout(this.soloTimer);
      this.soloTimer = null;
    }
    if (this.confettiTimer !== null) {
      window.clearTimeout(this.confettiTimer);
      this.confettiTimer = null;
    }
  }

  private getUsedNormalizedWords(): Set<string> {
    const used = new Set<string>();
    for (const entry of this.state.history) {
      const a = normalizeWordForSync(entry.hostWord);
      const b = normalizeWordForSync(entry.guestWord);
      if (a) used.add(a);
      if (b) used.add(b);
    }
    return used;
  }

  private updateBestRecord(rounds: number, broadcast: boolean): boolean {
    const prev = this.state.bestRounds;
    if (prev === null || rounds < prev) {
      this.state.bestRounds = rounds;
      saveBestRounds(rounds);
      if (broadcast && this.isOnline()) {
        this.hooks.sendPacket({
          k: 'best_record',
          bestRounds: rounds,
          byName: this.hooks.getLocalName(),
        });
      }
      return true;
    }
    return false;
  }

  private triggerCelebration(rounds: number, by: 'auto' | 'manual'): void {
    this.state.phase = 'matched';
    this.state.matchedBy = by;
    this.state.isNewBest = this.updateBestRecord(rounds, true);
    this.spawnConfetti();
    this.hooks.onPlayCelebration();
    this.hooks.onCelebrationBurst();

    const last = this.state.history[this.state.history.length - 1];
    if (last) {
      last.matchedBy = by;
    }

    const msg =
      by === 'auto'
        ? tx(
            `🎉 心电感应成功！第 ${rounds} 轮双双同频「${last?.hostWord ?? ''}」`,
            `🎉 Sinkron berhasil! Ronde ${rounds} sama-sama "${last?.hostWord ?? ''}"`
          )
        : tx(
            `🤝 心电感应成功！第 ${rounds} 轮双语/近义确认同频「${last?.hostWord ?? ''} ≈ ${last?.guestWord ?? ''}」`,
            `🤝 Sinkron berhasil! Ronde ${rounds} dikonfirmasi sama "${last?.hostWord ?? ''} ≈ ${last?.guestWord ?? ''}"`
          );
    this.hooks.onSystemChat(msg, true);
    this.render();
  }

  private spawnConfetti(): void {
    this.confettiEl.innerHTML = '';
    const colors = ['#f2b14c', '#e87d6f', '#7eb87a', '#78a9d6', '#d888b7', '#f7d66b'];
    const count = 38;
    for (let i = 0; i < count; i++) {
      const piece = document.createElement('span');
      piece.className = 'ws-confetti-piece';
      const left = Math.random() * 100;
      const delay = Math.random() * 0.45;
      const dur = 1.6 + Math.random() * 1.1;
      const drift = (Math.random() - 0.5) * 140;
      const rot = (Math.random() - 0.5) * 720;
      piece.style.left = `${left}%`;
      piece.style.background = colors[i % colors.length];
      piece.style.animationDelay = `${delay}s`;
      piece.style.animationDuration = `${dur}s`;
      piece.style.setProperty('--ws-drift', `${drift}px`);
      piece.style.setProperty('--ws-rot', `${rot}deg`);
      this.confettiEl.appendChild(piece);
    }
    this.state.confettiActive = true;
    if (this.confettiTimer !== null) window.clearTimeout(this.confettiTimer);
    this.confettiTimer = window.setTimeout(() => {
      this.confettiEl.innerHTML = '';
      this.state.confettiActive = false;
    }, 3200);
  }

  // ==================== GAME FLOW ====================

  private startGame(broadcast = true): void {
    this.clearTimers();
    this.confettiEl.innerHTML = '';
    const gameId = `ws_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const best = this.state.bestRounds ?? loadBestRounds();
    const onlineAtStart = this.isOnline() || Boolean(this.hooks.isSessionLive?.());

    this.state = {
      ...this.createEmptyState(),
      gameId,
      startedOnline: onlineAtStart,
      phase: 'playing',
      roundNo: 1,
      bestRounds: best,
    };

    if (broadcast && onlineAtStart) {
      this.hooks.sendPacket({
        k: 'start',
        gameId,
        starterName: this.hooks.getLocalName(),
        bestRounds: best,
      });
    }

    this.hooks.onPlayPop(640);
    this.render();
  }

  private advanceToNextRoundIfNeeded(targetRoundNo: number): void {
    if (targetRoundNo > this.state.roundNo && this.state.phase === 'revealed') {
      this.state.roundNo = targetRoundNo;
      this.state.phase = 'playing';
      this.state.myLocked = false;
      this.state.partnerLocked = false;
      this.state.myWord = '';
      this.state.partnerWord = null;
      this.state.myAgreedSame = false;
      this.state.partnerAgreedSame = false;
      this.state.justRevealed = false;
      this.state.inputWarning = '';
    }
  }

  private sendRevealWordIfReady(force = false): void {
    if (!this.isMultiplayerMatch() && !this.isOnline()) return;
    if (!this.state.myLocked || !this.state.partnerLocked) return;
    if (!this.state.myWord) return;
    if (!force && this.state.myRevealSentForRound === this.state.roundNo) return;

    this.state.myRevealSentForRound = this.state.roundNo;
    this.hooks.sendPacket({
      k: 'reveal_word',
      gameId: this.state.gameId,
      round: this.state.roundNo,
      roundNo: this.state.roundNo,
      slot: this.getMySlot(),
      word: this.state.myWord,
      senderName: this.hooks.getLocalName(),
    });
  }

  private submitWord(rawText: string): boolean {
    if (this.state.phase !== 'playing' && this.state.phase !== 'revealed') return false;

    const clean = rawText.trim();
    const norm = normalizeWordForSync(clean);
    if (!clean || !norm) {
      this.state.inputWarning = tx('⚠️ 请输入 1 个有效的词（不能为空）', '⚠️ Masukkan 1 kata yang valid');
      this.hooks.onPlayPop(320);
      this.render();
      return false;
    }

    const used = this.getUsedNormalizedWords();
    if (used.has(norm)) {
      this.state.inputWarning = tx(
        `🚫 「${clean}」在本局已经用过啦，换一个联想词吧！`,
        `🚫 "${clean}" sudah dipakai di game ini, pilih kata lain ya!`
      );
      this.hooks.onPlayPop(320);
      this.render();
      return false;
    }

    // If we are on the reveal screen and the player submits a new word, start the next round automatically!
    if (this.state.phase === 'revealed') {
      this.state.roundNo += 1;
      this.state.phase = 'playing';
      this.state.myLocked = false;
      this.state.partnerLocked = false;
      this.state.myWord = '';
      this.state.partnerWord = null;
      this.state.myAgreedSame = false;
      this.state.partnerAgreedSame = false;
      this.state.justRevealed = false;
    }

    if (this.state.myLocked) return false;

    this.state.inputWarning = '';
    this.state.myWord = clean;
    this.state.myLocked = true;
    this.hooks.onPlayPop(600);

    if (this.isMultiplayerMatch() || this.isOnline()) {
      // Anti-cheat step 1: NEVER send plaintext word inside lock packet!
      // 联机开局后严禁在弱网/重连时切入单人 AI 模式，始终走联机锁定流程并在重连后自动补发
      this.hooks.sendPacket({
        k: 'lock',
        gameId: this.state.gameId,
        round: this.state.roundNo,
        roundNo: this.state.roundNo,
        slot: this.getMySlot(),
        senderName: this.hooks.getLocalName(),
      });
      // Anti-cheat step 2: Only reveal word if partner is ALREADY locked for this round
      if (this.state.partnerLocked) {
        this.sendRevealWordIfReady();
      }
      if (this.state.partnerWord !== null) {
        this.resolveRoundReveal();
      } else {
        this.render();
      }
    } else {
      // Solo practice: simulate partner thinking & locking
      this.render();
      const targetRound = this.state.roundNo;
      if (this.soloTimer !== null) window.clearTimeout(this.soloTimer);
      this.soloTimer = window.setTimeout(() => {
        if (this.state.phase !== 'playing' || this.state.roundNo !== targetRound) return;
        const usedNow = this.getUsedNormalizedWords();
        const pool = getAppLang() === 'id' ? SOLO_PARTNER_WORDS_ID : SOLO_PARTNER_WORDS_ZH;
        const avail = pool.filter((w) => !usedNow.has(normalizeWordForSync(w)));
        const pick = avail[Math.floor(Math.random() * Math.max(1, avail.length))] || '咖啡';
        this.state.partnerLocked = true;
        this.state.partnerWord = pick;
        this.resolveRoundReveal();
      }, 650);
    }

    return true;
  }

  private resolveRoundReveal(): void {
    if (!this.state.myWord || this.state.partnerWord === null) return;
    // Prevent duplicate push for same round
    if (this.state.history.some((h) => h.roundNo === this.state.roundNo)) return;

    const mySlot = this.getMySlot();
    const myName = this.hooks.getLocalName() || tx('我', 'Aku');
    const partnerName = this.hooks.getPartnerName() || tx('伙伴', 'Pasangan');

    const hostWord = mySlot === 'host' ? this.state.myWord : this.state.partnerWord;
    const guestWord = mySlot === 'guest' ? this.state.myWord : this.state.partnerWord;
    const hostName = mySlot === 'host' ? myName : partnerName;
    const guestName = mySlot === 'guest' ? myName : partnerName;

    const isAutoMatch =
      normalizeWordForSync(hostWord) !== '' &&
      normalizeWordForSync(hostWord) === normalizeWordForSync(guestWord);

    const entry: WordSyncRoundEntry = {
      roundNo: this.state.roundNo,
      hostWord,
      guestWord,
      hostName,
      guestName,
      matchedBy: isAutoMatch ? 'auto' : null,
      at: Date.now(),
    };
    this.state.history.push(entry);
    this.state.justRevealed = true;
    this.state.myAgreedSame = false;
    this.state.partnerAgreedSame = false;

    if (this.flipTimer !== null) window.clearTimeout(this.flipTimer);
    this.flipTimer = window.setTimeout(() => {
      this.state.justRevealed = false;
      if (this.isOpen) {
        this.cardEl.querySelectorAll('.ws-flip-card').forEach((el) => el.classList.remove('just-revealed'));
      }
    }, 680);

    if (isAutoMatch) {
      this.triggerCelebration(this.state.roundNo, 'auto');
    } else {
      this.state.phase = 'revealed';
      this.hooks.onPlayPop(540);
      this.render();
    }
  }

  private submitAgreeSame(): void {
    if (this.state.phase !== 'revealed') return;
    if (this.state.myAgreedSame) return;

    this.state.myAgreedSame = true;
    this.hooks.onPlayPop(680);

    if (this.isMultiplayerMatch() || this.isOnline()) {
      this.hooks.sendPacket({
        k: 'agree_same',
        gameId: this.state.gameId,
        round: this.state.roundNo,
        roundNo: this.state.roundNo,
        slot: this.getMySlot(),
        senderName: this.hooks.getLocalName(),
      });
      if (this.state.partnerAgreedSame) {
        this.triggerCelebration(this.state.roundNo, 'manual');
      } else {
        this.render();
      }
    } else {
      // Solo practice: partner immediately agrees
      this.state.partnerAgreedSame = true;
      this.triggerCelebration(this.state.roundNo, 'manual');
    }
  }

  private returnToLobby(broadcast = true): void {
    this.clearTimers();
    this.confettiEl.innerHTML = '';
    const best = this.state.bestRounds;
    if (broadcast && (this.isMultiplayerMatch() || this.isOnline()) && this.state.gameId) {
      this.hooks.sendPacket({
        k: 'exit',
        gameId: this.state.gameId,
        byName: this.hooks.getLocalName(),
      });
    }
    this.state = {
      ...this.createEmptyState(),
      bestRounds: best,
    };
    this.render();
  }

  // ==================== INCOMING MQTT ====================

  public handleMessage(msg: WordSyncMsg): void {
    switch (msg.k) {
      case 'start': {
        this.clearTimers();
        this.confettiEl.innerHTML = '';
        let best = this.state.bestRounds ?? loadBestRounds();
        if (typeof msg.bestRounds === 'number' && (best === null || msg.bestRounds < best)) {
          best = msg.bestRounds;
          saveBestRounds(best);
        }
        this.state = {
          ...this.createEmptyState(),
          gameId: msg.gameId,
          startedOnline: true,
          phase: 'playing',
          roundNo: 1,
          bestRounds: best,
        };
        this.hooks.onPlayPop(660);
        this.hooks.onToast(
          tx(
            `🧠 ${msg.starterName} 发起了「心电感应 · 词频同频」！`,
            `🧠 ${msg.starterName} memulai "Word Sync / Sinkron Pikiran"!`
          )
        );
        this.open();
        break;
      }
      case 'lock': {
        if (msg.gameId !== this.state.gameId) return;
        if (msg.slot === this.getMySlot()) return;

        const msgRound = msg.round ?? msg.roundNo;
        // 若对方重连后重发了上一轮的锁定包，直接补发我方上一轮的亮词，帮助对方追平回合
        if (msgRound < this.state.roundNo) {
          const past = this.state.history.find((h) => h.roundNo === msgRound);
          if (past) {
            const mySlot = this.getMySlot();
            const myPastWord = mySlot === 'host' ? past.hostWord : past.guestWord;
            this.hooks.sendPacket({
              k: 'reveal_word',
              gameId: this.state.gameId,
              round: msgRound,
              roundNo: msgRound,
              slot: mySlot,
              word: myPastWord,
              senderName: this.hooks.getLocalName(),
            });
          }
          return;
        }

        // Partner might have already locked for the next round while we are viewing the reveal screen
        this.advanceToNextRoundIfNeeded(msgRound);
        if (msgRound !== this.state.roundNo) return;

        const wasPartnerLocked = this.state.partnerLocked;
        this.state.partnerLocked = true;
        if (!wasPartnerLocked) {
          this.hooks.onPlayPop(520);
        }

        if (this.state.myLocked) {
          // 强制补发一次亮词（防止对方断线期间丢包而卡在等待状态）
          this.sendRevealWordIfReady(true);
        } else if (!wasPartnerLocked) {
          this.hooks.onToast(
            tx('🔒 对方已锁定词频，轮到你啦！', '🔒 Pasangan sudah mengunci kata, giliranmu!')
          );
        }
        this.render();
        break;
      }
      case 'reveal_word': {
        if (msg.gameId !== this.state.gameId) return;
        if (msg.slot === this.getMySlot()) return;
        const msgRound = msg.round ?? msg.roundNo;
        this.advanceToNextRoundIfNeeded(msgRound);
        if (msgRound !== this.state.roundNo) return;
        this.state.partnerLocked = true;
        this.state.partnerWord = msg.word;

        if (this.state.myLocked && this.state.myWord) {
          this.sendRevealWordIfReady(true);
          this.resolveRoundReveal();
        } else {
          this.render();
        }
        break;
      }
      case 'agree_same': {
        if (msg.gameId !== this.state.gameId) return;
        if (msg.slot === this.getMySlot()) return;
        const msgRound = msg.round ?? msg.roundNo;
        if (msgRound !== this.state.roundNo || this.state.phase !== 'revealed') return;

        this.state.partnerAgreedSame = true;
        if (this.state.myAgreedSame) {
          this.triggerCelebration(this.state.roundNo, 'manual');
        } else {
          this.hooks.onPlayPop(640);
          this.hooks.onToast(
            tx(
              `🤝 ${msg.senderName} 认为意思一样，点击确认即可同频通关！`,
              `🤝 ${msg.senderName} merasa artinya sama! Ketuk konfirmasi untuk menang!`
            )
          );
          this.render();
        }
        break;
      }
      case 'sync_req': {
        if (msg.gameId !== this.state.gameId) return;
        if (msg.slot === this.getMySlot()) return;
        const msgRound = msg.round ?? msg.roundNo;
        const mySlot = this.getMySlot();
        const senderName = this.hooks.getLocalName();
        if (msgRound < this.state.roundNo) {
          const past = this.state.history.find((h) => h.roundNo === msgRound);
          if (past) {
            const myPastWord = mySlot === 'host' ? past.hostWord : past.guestWord;
            this.hooks.sendPacket({
              k: 'reveal_word',
              gameId: this.state.gameId,
              round: msgRound,
              roundNo: msgRound,
              slot: mySlot,
              word: myPastWord,
              senderName,
            });
          }
          return;
        }
        if (this.state.phase === 'playing' && this.state.myLocked) {
          this.hooks.sendPacket({
            k: 'lock',
            gameId: this.state.gameId,
            round: this.state.roundNo,
            roundNo: this.state.roundNo,
            slot: mySlot,
            senderName,
          });
          if (this.state.partnerLocked && this.state.myWord) {
            this.sendRevealWordIfReady(true);
          }
        } else if (this.state.phase === 'revealed' && this.state.myWord) {
          this.hooks.sendPacket({
            k: 'reveal_word',
            gameId: this.state.gameId,
            round: this.state.roundNo,
            roundNo: this.state.roundNo,
            slot: mySlot,
            word: this.state.myWord,
            senderName,
          });
          if (this.state.myAgreedSame) {
            this.hooks.sendPacket({
              k: 'agree_same',
              gameId: this.state.gameId,
              round: this.state.roundNo,
              roundNo: this.state.roundNo,
              slot: mySlot,
              senderName,
            });
          }
        }
        break;
      }
      case 'best_record': {
        const prev = this.state.bestRounds ?? loadBestRounds();
        if (prev === null || msg.bestRounds < prev) {
          this.state.bestRounds = msg.bestRounds;
          saveBestRounds(msg.bestRounds);
          if (this.isOpen) this.render();
        }
        break;
      }
      case 'exit': {
        if (this.state.gameId && msg.gameId === this.state.gameId) {
          this.hooks.onToast(
            tx(`↩️ ${msg.byName} 退出了心电感应`, `↩️ ${msg.byName} keluar dari Word Sync`)
          );
          this.returnToLobby(false);
        }
        break;
      }
    }
  }

  // ==================== RENDER ====================

  private renderSubtitleHtml(): string {
    const s = this.state;
    const online = this.isOnline();
    const reconnecting = Boolean(this.hooks.isReconnecting?.());
    const partnerName = this.hooks.getPartnerName() || tx('伙伴', 'Pasangan');
    const bestLabel =
      s.bestRounds !== null
        ? tx(`🏆 最佳：${s.bestRounds} 轮同频`, `🏆 Rekor: ${s.bestRounds} ronde`)
        : tx('🏆 暂无最佳纪录', '🏆 Belum ada rekor');

    let connBadge: string;
    if (s.phase !== 'lobby' && s.startedOnline) {
      // 联机对局中途绝不显示或切换单人 AI 模式：弱网/重连时仅显示「🟠 网络重连中…」
      connBadge =
        online && !reconnecting
          ? `🟢 ${tx(`已与 ${this.escape(partnerName)} 联机`, `Terhubung dgn ${this.escape(partnerName)}`)}`
          : `🟠 ${tx('网络重连中…', 'Menghubungkan ulang…')}`;
    } else if (reconnecting) {
      connBadge = `🟠 ${tx('网络重连中…', 'Menghubungkan ulang…')}`;
    } else if (online) {
      connBadge = `🟢 ${tx(`已与 ${this.escape(partnerName)} 联机`, `Terhubung dgn ${this.escape(partnerName)}`)}`;
    } else {
      connBadge = `🟡 ${tx('单人练习模式', 'Mode latihan solo')}`;
    }
    return `${connBadge} · ${bestLabel}`;
  }

  private render(): void {
    const s = this.state;
    const partnerName = this.hooks.getPartnerName() || tx('伙伴', 'Pasangan');

    this.lounge.setTitle(`🧠 ${tx('心电感应 · 词频同频', 'Word Sync · Sinkron Pikiran')}`);
    this.lounge.topCenterEl.innerHTML = `<span class="pg-status-pill ws-subtitle">${this.renderSubtitleHtml()}</span>`;

    if (s.phase === 'matched') {
      this.lounge.setOpponent(partnerName, 'happy', `💞 ${tx('灵魂同频！', 'Sinkron!')}`);
      this.lounge.flashSpotlight('gold', 900);
      this.lounge.spawnBurst('gold', 24);
    } else if (s.phase === 'playing') {
      this.lounge.setOpponent(
        partnerName,
        s.partnerLocked ? 'locked' : 'thinking',
        s.partnerLocked ? PARTY_TEXT.loungeLocked() : PARTY_TEXT.partnerThinking()
      );
    } else if (s.phase === 'revealed') {
      this.lounge.setOpponent(partnerName, 'smirk', tx('✨ 已亮词！', '✨ Terbuka!'));
    } else {
      this.lounge.setOpponent(partnerName, 'idle', PARTY_TEXT.loungeReady());
    }

    this.cardEl.innerHTML = `
      <div class="ws-body" style="width:100%;">
        ${s.phase === 'lobby' ? this.renderLobby() : ''}
        ${s.phase === 'playing' ? this.renderPlaying(partnerName) : ''}
        ${s.phase === 'revealed' ? this.renderRevealed(partnerName) : ''}
        ${s.phase === 'matched' ? this.renderMatched(partnerName) : ''}
      </div>
    `;

    this.bindEvents();
  }

  private renderLobby(): string {
    const s = this.state;
    return `
      <div class="ws-hero-card">
        <div class="ws-hero-icons">💭 ✨ 🧠</div>
        <div class="ws-hero-title">${tx('双盲亮词 · 联想收敛 · 默契同频', 'Tulis Rahasia · Ungkap Bersama · Sinkron!')}</div>
        <div class="ws-hero-rules">
          <div>1️⃣ ${tx('每轮各自输入 1 个词（中文或印尼语），不可重复历史词', 'Tiap ronde tulis 1 kata (ZH / ID), tidak boleh mengulang kata')}</div>
          <div>2️⃣ ${tx('双方全部锁定前隐藏内容，防止偷看作弊', 'Kata disembunyikan sampai keduanya mengunci')}</div>
          <div>3️⃣ ${tx('同时翻牌揭晓，逐步向同一个词收敛！', 'Kartu dibuka bersamaan hingga kata kalian sama!')}</div>
          <div>4️⃣ ${tx('支持中印双语/近义词手动确认「意思一样，算同频！」', 'Mendukung konfirmasi manual untuk kata sinonim / beda bahasa!')}</div>
        </div>
        ${s.bestRounds !== null
          ? `<div class="ws-best-chip">🏆 ${tx(`双人最佳纪录：${s.bestRounds} 轮达成同频`, `Rekor terbaik: ${s.bestRounds} ronde`)}</div>`
          : ''}
      </div>
      <div class="ws-lobby-actions">
        <button type="button" class="btn-primary ws-start-btn" id="ws-start-btn">
          🚀 ${tx('开始心电感应', 'Mulai Word Sync')}
        </button>
      </div>
    `;
  }

  private renderStatusBubbles(partnerName: string): string {
    const s = this.state;
    const myStatus = s.myLocked
      ? `✅ ${tx('已锁定', 'Terkunci')}`
      : `💭 ${tx('思考中…', 'Berpikir…')}`;
    const partnerStatus = s.partnerLocked
      ? `✅ ${tx('已锁定', 'Terkunci')}`
      : `💭 ${tx('思考中…', 'Berpikir…')}`;

    return `
      <div class="ws-status-row">
        <div class="ws-status-bubble ${s.myLocked ? 'locked' : 'thinking'}">
          <div class="ws-sb-name">${tx('我', 'Aku')}</div>
          <div class="ws-sb-state">${myStatus}</div>
        </div>
        <div class="ws-status-mid">⚡</div>
        <div class="ws-status-bubble ${s.partnerLocked ? 'locked' : 'thinking'}">
          <div class="ws-sb-name">${this.escape(partnerName)}</div>
          <div class="ws-sb-state">${partnerStatus}</div>
        </div>
      </div>
    `;
  }

  private renderLadder(): string {
    const list = this.state.history;
    if (list.length === 0) return '';
    const mySlot = this.getMySlot();

    return `
      <div class="ws-ladder-wrap">
        <div class="ws-ladder-title">🪜 ${tx('联想阶梯（收敛轨迹）', 'Tangga Asosiasi')}</div>
        <div class="ws-ladder">
          ${[...list]
            .reverse()
            .map((h) => {
              const myW = mySlot === 'host' ? h.hostWord : h.guestWord;
              const peerW = mySlot === 'guest' ? h.hostWord : h.guestWord;
              const isMatch = h.matchedBy !== null;
              return `
                <div class="ws-ladder-row ${isMatch ? 'matched' : ''}">
                  <span class="ws-ladder-round">${tx(`第 ${h.roundNo} 轮`, `R${h.roundNo}`)}</span>
                  <span class="ws-ladder-word mine">${this.escape(myW)}</span>
                  <span class="ws-ladder-sep">${isMatch ? '🎉' : 'vs'}</span>
                  <span class="ws-ladder-word peer">${this.escape(peerW)}</span>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    `;
  }

  private renderPlaying(partnerName: string): string {
    const s = this.state;
    return `
      <div class="ws-phase-bar">
        <span>🧠 ${tx(`第 ${s.roundNo} 轮 · 双盲出词`, `Ronde ${s.roundNo} · Tulis Kata`)}</span>
        <button type="button" class="chip-btn" id="ws-exit-btn">↩ ${tx('退出', 'Keluar')}</button>
      </div>

      ${this.renderStatusBubbles(partnerName)}

      ${s.myLocked
        ? `<div class="ws-wait-banner">
            ✅ ${tx(`你已锁定本轮词频：「${this.escape(s.myWord)}」`, `Katamu terkunci: "${this.escape(s.myWord)}"`)}
            <br/>⏳ ${tx('正在等待对方锁定后同时翻牌揭晓…', 'Menunggu pasangan mengunci agar terbuka bersamaan…')}
          </div>`
        : `<form class="ws-input-row" id="ws-word-form">
            <input type="text" id="ws-word-input" maxlength="24" placeholder="${tx('输入 1 个联想词（中文 / 印尼语）...', 'Ketik 1 kata asosiasi (ZH / ID)...')}" autocomplete="off" />
            <button type="submit" class="btn-primary">✅ ${tx('锁定', 'Kunci')}</button>
          </form>`}

      ${s.inputWarning ? `<div class="ws-inline-warn">${this.escape(s.inputWarning)}</div>` : ''}
      ${this.renderLadder()}
    `;
  }

  private renderRevealed(partnerName: string): string {
    const s = this.state;
    const latest = s.history[s.history.length - 1];
    const mySlot = this.getMySlot();
    const myW = latest ? (mySlot === 'host' ? latest.hostWord : latest.guestWord) : s.myWord;
    const peerW = latest ? (mySlot === 'guest' ? latest.hostWord : latest.guestWord) : s.partnerWord ?? '';
    const flipClass = s.justRevealed ? 'just-revealed' : '';

    const agreeLabel = s.myAgreedSame
      ? `✅ ${tx('已确认，等对方点确认…', 'Menunggu konfirmasi pasangan…')}`
      : s.partnerAgreedSame
        ? `🤝 ${tx('对方觉得一样！点此算同频', 'Pasangan setuju sama! Ketuk di sini')}`
        : `🤝 ${tx('意思一样，算同频！', 'Sama artinya, anggap cocok!')}`;

    return `
      <div class="ws-phase-bar">
        <span>✨ ${tx(`第 ${s.roundNo} 轮 · 同时亮词`, `Ronde ${s.roundNo} · Terbuka!`)}</span>
        <button type="button" class="chip-btn" id="ws-exit-btn">↩ ${tx('退出', 'Keluar')}</button>
      </div>

      <div class="ws-reveal-pair">
        <div class="ws-flip-card mine ${flipClass}">
          <div class="ws-fc-label">${tx('我', 'Aku')}</div>
          <div class="ws-fc-word">${this.escape(myW)}</div>
        </div>
        <div class="ws-reveal-vs">vs</div>
        <div class="ws-flip-card peer ${flipClass}">
          <div class="ws-fc-label">${this.escape(partnerName)}</div>
          <div class="ws-fc-word">${this.escape(peerW)}</div>
        </div>
      </div>

      <button type="button" class="btn-warm ws-agree-btn ${s.myAgreedSame ? 'active' : ''}" id="ws-agree-btn" ${s.myAgreedSame ? 'disabled' : ''}>
        ${agreeLabel}
      </button>

      <div class="ws-next-hint">
        💡 ${tx('还没同频？根据这两个词的共同联想，直接输入下一轮的词！', 'Belum sama? Langsung tulis kata berikutnya untuk mendekat!')}
      </div>

      <form class="ws-input-row" id="ws-word-form">
        <input type="text" id="ws-word-input" maxlength="24" placeholder="${tx(`输入第 ${s.roundNo + 1} 轮联想词…`, `Ketik kata ronde ${s.roundNo + 1}…`)}" autocomplete="off" />
        <button type="submit" class="btn-primary">✅ ${tx('锁定', 'Kunci')}</button>
      </form>

      ${s.inputWarning ? `<div class="ws-inline-warn">${this.escape(s.inputWarning)}</div>` : ''}
      ${this.renderLadder()}
    `;
  }

  private renderMatched(partnerName: string): string {
    const s = this.state;
    const latest = s.history[s.history.length - 1];
    const mySlot = this.getMySlot();
    const myW = latest ? (mySlot === 'host' ? latest.hostWord : latest.guestWord) : '';
    const peerW = latest ? (mySlot === 'guest' ? latest.hostWord : latest.guestWord) : '';
    const rounds = latest?.roundNo ?? s.roundNo;

    return `
      <div class="ws-matched-box">
        <div class="ws-matched-badge">
          🎉 ${tx('心电感应成功！', 'Sinkron Pikiran Berhasil!')}
        </div>
        <div class="ws-matched-rounds">
          ${tx(`${rounds} 轮同频`, `Sinkron dalam ${rounds} ronde`)}
          ${s.isNewBest ? `<span class="ws-new-best">🏅 ${tx('新纪录！', 'Rekor Baru!')}</span>` : ''}
        </div>
        <div class="ws-reveal-pair">
          <div class="ws-flip-card matched">
            <div class="ws-fc-label">${tx('我', 'Aku')}</div>
            <div class="ws-fc-word">${this.escape(myW)}</div>
          </div>
          <div class="ws-reveal-vs">💞</div>
          <div class="ws-flip-card matched">
            <div class="ws-fc-label">${this.escape(partnerName)}</div>
            <div class="ws-fc-word">${this.escape(peerW)}</div>
          </div>
        </div>
        <div class="ws-matched-sub">
          ${s.matchedBy === 'manual'
            ? tx('🤝 通过双语 / 近义词共同确认达成同频', '🤝 Dikonfirmasi bersama sebagai makna sama')
            : tx('✨ 词汇完全一致，默契满分！', '✨ Kata persis sama, kompak banget!')}
        </div>
        ${s.bestRounds !== null
          ? `<div class="ws-best-chip">🏆 ${tx(`历史最佳：${s.bestRounds} 轮同频`, `Rekor terbaik: ${s.bestRounds} ronde`)}</div>`
          : ''}
        <div class="ws-reveal-actions">
          <button type="button" class="btn-secondary" id="ws-exit-btn">↩ ${tx('退出', 'Keluar')}</button>
          <button type="button" class="btn-primary" id="ws-restart-btn">🔄 ${tx('再来一局', 'Main Lagi')}</button>
        </div>
      </div>

      ${this.renderLadder()}
    `;
  }

  private bindEvents(): void {
    this.cardEl.querySelector('#ws-close')?.addEventListener('click', () => this.close());
    this.cardEl.querySelector('#ws-start-btn')?.addEventListener('click', () => this.startGame(true));
    this.cardEl.querySelector('#ws-restart-btn')?.addEventListener('click', () => this.startGame(true));
    this.cardEl.querySelector('#ws-exit-btn')?.addEventListener('click', () => this.returnToLobby(true));
    this.cardEl.querySelector('#ws-agree-btn')?.addEventListener('click', () => this.submitAgreeSame());

    this.cardEl.querySelector('#ws-word-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = this.cardEl.querySelector<HTMLInputElement>('#ws-word-input');
      if (!input) return;
      const val = input.value;
      if (this.submitWord(val)) {
        input.value = '';
      }
    });
  }
}
