import { PARTY_TEXT, tx } from '../../i18n';
import { TabletopLounge } from '../../ui/tabletopLounge';
import {
  generateWyrQuestionsWithDeepSeek,
  isAiEnabled,
  loadAiConfig,
  saveAiConfig,
} from '../deepseek';
import type { PartyGameHooks, PartyGameMsg, PartySlot } from './types';
import {
  getWyrQuestionById,
  loadWyrRecentHistory,
  pickLocalWyrQuestions,
  saveWyrRecentHistory,
  WYR_STYLES,
  type WyrHistoryEntry,
  type WyrQuestion,
  type WyrStyleId,
} from './wyrData';

interface WyrRecord {
  questionId: string;
  myChoice: 'A' | 'B';
  partnerChoice: 'A' | 'B';
  matched: boolean;
}

export class WouldYouRatherGame {
  private hooks: PartyGameHooks;
  private lounge: TabletopLounge;
  private cardEl: HTMLDivElement;
  private isOpen = false;

  private gameId = '';
  private startedOnline = false;
  private phase: 'lobby' | 'picking' | 'revealed' | 'summary' = 'lobby';
  private questionIds: string[] = [];
  private activeQuestions: WyrQuestion[] = [];
  private questionSource: 'ai' | 'local' = 'local';
  private selectedStyle: WyrStyleId = 'random';
  private recentHistory: WyrHistoryEntry[] = loadWyrRecentHistory();
  private seenPrompts = new Set<string>(this.recentHistory.map((h) => h.promptZh));
  private isGenerating = false;
  private settingsOpen = false;
  private qIndex = 0;

  private myChoice: 'A' | 'B' | null = null;
  private partnerLocked = false;
  private partnerChoice: 'A' | 'B' | null = null;
  private revealSentForIdx = -1;
  private records: WyrRecord[] = [];
  private soloTimer: number | null = null;

  constructor(hooks: PartyGameHooks) {
    this.hooks = hooks;
    this.lounge = new TabletopLounge({
      id: 'party-wyr-modal',
      title: PARTY_TEXT.wyrTitle(),
      perspective: 'flat',
      extraClass: 'tl-wyr',
      onExit: () => this.close(this.isActiveMatch()),
      onEmote: (em) => this.hooks.onEmote?.(em),
    });
    this.cardEl = document.createElement('div');
    this.cardEl.className = 'tl-lounge-panel';
    this.lounge.boardSlotEl.appendChild(this.cardEl);
  }

  public get openState(): boolean {
    return this.isOpen;
  }

  public isActiveMatch(): boolean {
    return this.phase === 'picking' || this.phase === 'revealed';
  }

  private clearSoloTimer(): void {
    if (this.soloTimer !== null) {
      window.clearTimeout(this.soloTimer);
      this.soloTimer = null;
    }
  }

  private getMySlot(): PartySlot {
    return this.hooks.getRole() === 'guest' ? 'guest' : 'host';
  }

  private isOnline(): boolean {
    return this.hooks.isConnected() && this.hooks.getRole() !== 'solo';
  }

  private getPartnerDisplayName(): string {
    if (this.startedOnline || this.isOnline()) return this.hooks.getPartnerName();
    return tx('暖木伙伴', 'Bot Vila');
  }

  private getQuestionById(id: string): WyrQuestion {
    return this.activeQuestions.find((q) => q.id === id) ?? getWyrQuestionById(id);
  }

  private getCurrentQuestion(): WyrQuestion {
    return this.activeQuestions[this.qIndex] ?? getWyrQuestionById(this.questionIds[this.qIndex] ?? 'wyr_01');
  }

  private rememberQuestions(qs: WyrQuestion[]): void {
    for (const q of qs) {
      if (q.promptZh) {
        this.seenPrompts.add(q.promptZh);
        this.recentHistory.push({
          promptZh: q.promptZh,
          aZh: q.aZh,
          bZh: q.bZh,
        });
      }
    }
    if (this.recentHistory.length > 60) {
      this.recentHistory = this.recentHistory.slice(-60);
    }
    saveWyrRecentHistory(this.recentHistory);
    if (this.seenPrompts.size > 60) {
      const keep = Array.from(this.seenPrompts).slice(-60);
      this.seenPrompts = new Set(keep);
    }
  }

  public open(): void {
    this.isOpen = true;
    this.lounge.open();
    this.render();
  }

  public close(notify = false): void {
    if (notify && this.startedOnline && this.isActiveMatch()) {
      this.hooks.sendPacket({
        game: 'wyr',
        k: 'exit',
        gameId: this.gameId,
        byName: this.hooks.getLocalName(),
      });
    }
    this.clearSoloTimer();
    this.isGenerating = false;
    this.isOpen = false;
    this.lounge.close();
  }

  public refreshConnectionState(): void {
    if (this.isOpen) this.render();
  }

  public refreshLanguage(): void {
    this.lounge.setTitle(PARTY_TEXT.wyrTitle());
    this.lounge.refreshLabels();
    if (this.isOpen) this.render();
  }

  public resyncOnReconnect(): void {
    if (!this.startedOnline || !this.gameId || !this.isActiveMatch()) {
      this.refreshConnectionState();
      return;
    }
    const slot = this.getMySlot();
    if (this.myChoice) {
      this.hooks.sendPacket({
        game: 'wyr',
        k: 'lock',
        gameId: this.gameId,
        qIndex: this.qIndex,
        slot,
        senderName: this.hooks.getLocalName(),
      });
      if (this.partnerLocked) {
        this.hooks.sendPacket({
          game: 'wyr',
          k: 'reveal',
          gameId: this.gameId,
          qIndex: this.qIndex,
          slot,
          choice: this.myChoice,
          senderName: this.hooks.getLocalName(),
        });
      }
    }
    this.hooks.sendPacket({
      game: 'wyr',
      k: 'sync_req',
      gameId: this.gameId,
      qIndex: this.qIndex,
      slot,
    });
  }

  private async startNewGame(preferAi = true): Promise<void> {
    if (this.isGenerating) return;
    this.clearSoloTimer();
    const online = this.isOnline();
    const styleMeta = WYR_STYLES.find((s) => s.id === this.selectedStyle) ?? WYR_STYLES[0];

    let questions: WyrQuestion[] = [];
    let source: 'ai' | 'local' = 'local';

    if (preferAi && isAiEnabled()) {
      this.isGenerating = true;
      this.render();
      try {
        const generated = await generateWyrQuestionsWithDeepSeek({
          styleLabel: styleMeta.labelZh,
          styleHint: styleMeta.hint,
          seenPrompts: Array.from(this.seenPrompts),
          recentHistory: this.recentHistory,
          count: 5,
        });
        if (!this.isOpen) {
          this.isGenerating = false;
          return;
        }
        if (generated && generated.length > 0) {
          questions = generated.slice(0, 5);
          if (questions.length < 5) {
            const tempSeen = new Set([...this.seenPrompts, ...questions.map((q) => q.promptZh)]);
            const extra = pickLocalWyrQuestions(5 - questions.length, this.selectedStyle, tempSeen);
            questions = [...questions, ...extra].slice(0, 5);
          }
          source = 'ai';
        } else {
          this.hooks.onToast(
            tx(
              '⚡ AI 出题暂不可用，已自动切换本地趣味题库开局～',
              '⚡ Soal AI sedang tidak tersedia, otomatis pakai bank soal lokal~'
            )
          );
        }
      } catch {
        this.hooks.onToast(
          tx(
            '⚡ AI 出题超时，已自动切换本地趣味题库开局～',
            '⚡ Waktu tunggu AI habis, otomatis pakai bank soal lokal~'
          )
        );
      } finally {
        this.isGenerating = false;
      }
    }

    if (questions.length === 0) {
      questions = pickLocalWyrQuestions(5, this.selectedStyle, this.seenPrompts);
      source = 'local';
    }

    this.rememberQuestions(questions);
    this.startedOnline = online;
    this.gameId = `wyr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    this.activeQuestions = questions;
    this.questionIds = questions.map((q) => q.id);
    this.questionSource = source;
    this.qIndex = 0;
    this.phase = 'picking';
    this.myChoice = null;
    this.partnerLocked = false;
    this.partnerChoice = null;
    this.revealSentForIdx = -1;
    this.records = [];

    this.hooks.onPlayPop(640);
    if (source === 'ai') {
      this.hooks.onToast(
        tx(
          `🤖 DeepSeek 已生成 5 道「${styleMeta.labelZh}」新题！`,
          `🤖 DeepSeek membuat 5 soal baru (${styleMeta.labelId})!`
        )
      );
    }
    if (online) {
      this.hooks.sendPacket({
        game: 'wyr',
        k: 'start',
        gameId: this.gameId,
        questionIds: this.questionIds,
        questions: this.activeQuestions,
        source,
        styleTag: styleMeta.labelZh,
        starterName: this.hooks.getLocalName(),
      });
      this.hooks.onSystemChat(
        source === 'ai'
          ? `⚡ ${this.hooks.getLocalName()} 用 DeepSeek AI 生成了 5 道「${styleMeta.labelZh}」默契二选一新题！`
          : `⚡ ${this.hooks.getLocalName()} 发起了「默契二选一」5 题测试！`
      );
    }
    this.render();
  }

  private pickChoice(choice: 'A' | 'B'): void {
    if (this.phase !== 'picking' || this.myChoice !== null) return;
    this.myChoice = choice;
    this.hooks.onPlayPop(620);

    if (this.startedOnline) {
      const slot = this.getMySlot();
      this.hooks.sendPacket({
        game: 'wyr',
        k: 'lock',
        gameId: this.gameId,
        qIndex: this.qIndex,
        slot,
        senderName: this.hooks.getLocalName(),
      });
      this.tryRevealRound();
    } else {
      // Solo practice mode ONLY
      this.soloTimer = window.setTimeout(() => {
        this.soloTimer = null;
        if (this.startedOnline || this.phase !== 'picking') return;
        this.partnerLocked = true;
        this.partnerChoice = Math.random() < 0.5 ? 'A' : 'B';
        this.completeReveal();
      }, 650);
    }
    this.render();
  }

  private tryRevealRound(): void {
    if (!this.startedOnline || !this.myChoice || !this.partnerLocked) return;
    if (this.revealSentForIdx !== this.qIndex) {
      this.revealSentForIdx = this.qIndex;
      this.hooks.sendPacket({
        game: 'wyr',
        k: 'reveal',
        gameId: this.gameId,
        qIndex: this.qIndex,
        slot: this.getMySlot(),
        choice: this.myChoice,
        senderName: this.hooks.getLocalName(),
      });
    }
    if (this.partnerChoice) {
      this.completeReveal();
    }
  }

  private completeReveal(): void {
    if (this.phase !== 'picking' || !this.myChoice || !this.partnerChoice) return;
    this.phase = 'revealed';
    const matched = this.myChoice === this.partnerChoice;
    const qid = this.questionIds[this.qIndex];
    if (!this.records.some((r) => r.questionId === qid)) {
      this.records.push({
        questionId: qid,
        myChoice: this.myChoice,
        partnerChoice: this.partnerChoice,
        matched,
      });
    }
    if (matched) {
      this.hooks.onPlayComboChord(3);
    } else {
      this.hooks.onPlayPop(440);
    }
    this.render();
  }

  private advanceNext(broadcast: boolean): void {
    if (this.phase !== 'revealed') return;
    const nextIdx = this.qIndex + 1;
    if (broadcast && this.startedOnline) {
      this.hooks.sendPacket({
        game: 'wyr',
        k: 'next',
        gameId: this.gameId,
        qIndex: nextIdx,
      });
    }
    if (nextIdx >= this.questionIds.length) {
      this.phase = 'summary';
      const pct = Math.round((this.records.filter((r) => r.matched).length / Math.max(1, this.records.length)) * 100);
      this.hooks.onPlayCelebration();
      if (pct >= 60) this.hooks.onCelebrationBurst();
      if (broadcast) {
        this.hooks.onSystemChat(`⚡ 「默契二选一」结算完成：本局默契度 ${pct}%！`, pct >= 60);
      }
      this.render();
      return;
    }
    this.qIndex = nextIdx;
    this.phase = 'picking';
    this.myChoice = null;
    this.partnerLocked = false;
    this.partnerChoice = null;
    this.revealSentForIdx = -1;
    this.hooks.onPlayPop(560);
    this.render();
  }

  public handleMessage(msg: Extract<PartyGameMsg, { game: 'wyr' }>): void {
    switch (msg.k) {
      case 'start': {
        this.clearSoloTimer();
        this.isGenerating = false;
        this.startedOnline = true;
        this.gameId = msg.gameId;
        if (Array.isArray(msg.questions) && msg.questions.length > 0) {
          this.activeQuestions = msg.questions.slice(0, 5);
          this.questionIds = this.activeQuestions.map((q) => q.id);
        } else {
          this.questionIds = msg.questionIds.slice(0, 5);
          this.activeQuestions = this.questionIds.map((id) => getWyrQuestionById(id));
        }
        this.questionSource = msg.source === 'ai' ? 'ai' : 'local';
        this.rememberQuestions(this.activeQuestions);
        this.qIndex = 0;
        this.phase = 'picking';
        this.myChoice = null;
        this.partnerLocked = false;
        this.partnerChoice = null;
        this.revealSentForIdx = -1;
        this.records = [];
        this.open();
        this.hooks.onPlayPop(680);
        this.hooks.onToast(
          this.questionSource === 'ai'
            ? `🤖 ${msg.starterName} 用 DeepSeek 生成了「默契二选一」AI 新题邀你同玩！`
            : `⚡ ${msg.starterName} 邀请你来测一局「默契二选一」！`
        );
        break;
      }
      case 'lock': {
        if (msg.gameId !== this.gameId || msg.slot === this.getMySlot() || msg.qIndex !== this.qIndex) return;
        this.partnerLocked = true;
        this.hooks.onPlayPop(520);
        this.tryRevealRound();
        this.render();
        break;
      }
      case 'reveal': {
        if (msg.gameId !== this.gameId || msg.slot === this.getMySlot() || msg.qIndex !== this.qIndex) return;
        this.partnerLocked = true;
        this.partnerChoice = msg.choice;
        this.tryRevealRound();
        this.render();
        break;
      }
      case 'next': {
        if (msg.gameId !== this.gameId) return;
        if (this.phase === 'revealed' && msg.qIndex === this.qIndex + 1) {
          this.advanceNext(false);
        }
        break;
      }
      case 'sync_req': {
        if (msg.gameId !== this.gameId || msg.slot === this.getMySlot()) return;
        if (msg.qIndex === this.qIndex && this.myChoice) {
          this.hooks.sendPacket({
            game: 'wyr',
            k: 'lock',
            gameId: this.gameId,
            qIndex: this.qIndex,
            slot: this.getMySlot(),
            senderName: this.hooks.getLocalName(),
          });
          if (this.partnerLocked || this.phase === 'revealed') {
            this.hooks.sendPacket({
              game: 'wyr',
              k: 'reveal',
              gameId: this.gameId,
              qIndex: this.qIndex,
              slot: this.getMySlot(),
              choice: this.myChoice,
              senderName: this.hooks.getLocalName(),
            });
          }
        }
        break;
      }
      case 'exit': {
        if (msg.gameId && msg.gameId !== this.gameId) return;
        this.hooks.onToast(`⚡ ${msg.byName} 退出了默契二选一`);
        if (this.isActiveMatch()) {
          this.phase = 'lobby';
          this.render();
        }
        break;
      }
    }
  }

  private renderStatusTag(): string {
    if (this.hooks.isReconnecting()) return `<span class="pg-status-pill warn">${PARTY_TEXT.reconnectingTag()}</span>`;
    if (this.startedOnline || this.isOnline()) {
      return `<span class="pg-status-pill online">${PARTY_TEXT.onlineTag(this.hooks.getPartnerName())}</span>`;
    }
    return `<span class="pg-status-pill solo">${PARTY_TEXT.soloTag()}</span>`;
  }

  private renderAiSettingsPanel(): string {
    const cfg = loadAiConfig();
    const hasCustom = Boolean(cfg.customApiKey.trim());
    const statusText = !cfg.enabled
      ? tx('⏸️ 已关闭 AI 出题（仅用本地题库）', '⏸️ Soal AI nonaktif (bank lokal)')
      : hasCustom
        ? tx('🔑 已使用自定义 DeepSeek Key', '🔑 Pakai DeepSeek Key kustom')
        : tx('✨ 内置默认 DeepSeek Key 已就绪', '✨ DeepSeek Key bawaan siap');

    return `
      <div class="wyr-ai-cfg-box">
        <button type="button" class="wyr-ai-cfg-toggle" id="wyr-ai-cfg-toggle">
          <span>⚙️ ${tx('AI 出题（DeepSeek API）', 'Pengaturan AI (DeepSeek API)')}</span>
          <span class="wyr-ai-cfg-status">${statusText} ${this.settingsOpen ? '▲' : '▼'}</span>
        </button>
        ${
          this.settingsOpen
            ? `
          <div class="wyr-ai-cfg-body">
            <label class="wyr-ai-cfg-check">
              <input type="checkbox" id="wyr-ai-enable-chk" ${cfg.enabled ? 'checked' : ''} />
              <span>${tx('开局优先调用 DeepSeek-Chat 动态生成 5 道新题', 'Gunakan DeepSeek-Chat untuk membuat 5 soal baru')}</span>
            </label>
            <div class="wyr-ai-cfg-row">
              <input
                type="password"
                id="wyr-ai-key-input"
                class="wyr-ai-key-input"
                value="${this.escAttr(cfg.customApiKey)}"
                placeholder="${this.escAttr(tx('留空即自动使用内置默认 Key，可填 sk-... 覆盖', 'Kosongkan untuk Key bawaan, atau isi sk-...'))}"
                autocomplete="off"
              />
            </div>
            <div class="wyr-ai-cfg-actions">
              <button type="button" class="tl-glass-btn primary" id="wyr-ai-save-btn">${tx('保存 Key', 'Simpan Key')}</button>
              <button type="button" class="tl-glass-btn" id="wyr-ai-clear-btn">${tx('清除并恢复默认', 'Reset ke Bawaan')}</button>
            </div>
            <div class="wyr-ai-cfg-tip">
              ${tx('优先读取本地 localStorage；留空时自动使用内置默认 Key；若超时或余额不足将自动无感回退本地题库。', 'Prioritas localStorage; kosong = Key bawaan; jika gagal/timeout otomatis kembali ke soal lokal.')}
            </div>
          </div>
        `
            : ''
        }
      </div>
    `;
  }

  private render(): void {
    const partnerName = this.getPartnerDisplayName();
    const myName = this.hooks.getLocalName();

    this.lounge.topCenterEl.innerHTML = this.renderStatusTag();

    if (this.phase === 'lobby') {
      const aiOn = isAiEnabled();
      const styleChipsHtml = WYR_STYLES.map(
        (s) => `
          <button
            type="button"
            class="wyr-style-chip${s.id === this.selectedStyle ? ' active' : ''}"
            data-wyr-style="${s.id}"
            ${this.isGenerating ? 'disabled' : ''}
          >
            <span>${s.icon}</span>
            <span>${this.esc(tx(s.labelZh, s.labelId))}</span>
          </button>
        `
      ).join('');

      this.lounge.setTitle(PARTY_TEXT.wyrTitle());
      this.lounge.setOpponent(partnerName, 'idle', PARTY_TEXT.loungeReady());
      this.lounge.bottomStatusEl.innerHTML = '';
      this.cardEl.innerHTML = `
        <p class="modal-desc">${PARTY_TEXT.wyrSub()}</p>
        <div class="pg-lobby-box">
          <div class="wyr-style-section">
            <div class="wyr-style-head">🎨 ${tx('选择出题风格', 'Pilih Gaya Soal')}</div>
            <div class="wyr-style-chips">${styleChipsHtml}</div>
          </div>
          <div class="pg-rule-note">
            ✨ ${tx('支持 DeepSeek AI 动态定制 5 道双人二选一新题（不重复、联机双端同步），网络波动自动兜底本地 28 组双语题库！', 'Didukung DeepSeek AI (5 soal unik sinkron 2P), otomatis fallback ke 28 soal lokal jika gagal!')}
          </div>
          <div class="wyr-start-actions">
            <button type="button" class="tl-glass-btn primary full-w" id="wyr-start-ai-btn" ${this.isGenerating ? 'disabled' : ''}>
              ${
                this.isGenerating
                  ? tx('🤖 DeepSeek 正在定制 5 道新题…', '🤖 DeepSeek membuat 5 soal baru…')
                  : aiOn
                    ? tx('✨ AI 生成新题库 · 开局', '✨ Buat Soal AI · Mulai')
                    : PARTY_TEXT.startMatch()
              }
            </button>
            ${
              aiOn
                ? `<button type="button" class="tl-glass-btn" id="wyr-start-local-btn" ${this.isGenerating ? 'disabled' : ''}>
                    📚 ${tx('本地题库速开', 'Soal Lokal Cepat')}
                  </button>`
                : ''
            }
          </div>
          ${this.renderAiSettingsPanel()}
        </div>
      `;
    } else if (this.phase === 'summary') {
      const matchCount = this.records.filter((r) => r.matched).length;
      const pct = Math.round((matchCount / Math.max(1, this.records.length)) * 100);
      this.lounge.setTitle(`${PARTY_TEXT.wyrTitle()} · ${pct}%`);
      this.lounge.setOpponent(partnerName, 'happy', `${pct}% ${tx('灵魂默契', 'Kompak')}`);
      this.lounge.bottomStatusEl.innerHTML = '';
      const verdict =
        pct >= 100
          ? tx('💞 100% 满分灵魂伴侣！心有灵犀！', '💞 100% Sehati banget! Sempurna!')
          : pct >= 80
            ? tx('💘 超高默契！几乎事事同频！', '💘 Kompak luar biasa!')
            : pct >= 60
              ? tx('✨ 默契满满，又保留可爱的小个性！', '✨ Cukup kompak dengan keunikan masing-masing!')
              : tx('🌈 互补搭档！在一起每天都有新鲜感～', '🌈 Pasangan saling melengkapi yang seru!');

      const rowsHtml = this.records
        .map((rec, i) => {
          const q = this.getQuestionById(rec.questionId);
          const myTxt = rec.myChoice === 'A' ? `${q.aIcon} ${tx(q.aZh, q.aId)}` : `${q.bIcon} ${tx(q.bZh, q.bId)}`;
          const pTxt = rec.partnerChoice === 'A' ? `${q.aIcon} ${tx(q.aZh, q.aId)}` : `${q.bIcon} ${tx(q.bZh, q.bId)}`;
          return `
            <div class="wyr-summary-row ${rec.matched ? 'match' : 'diff'}">
              <div class="wyr-sum-q">Q${i + 1}. ${this.esc(tx(q.promptZh, q.promptId))} ${rec.matched ? '💘' : '😆'}</div>
              <div class="wyr-sum-picks">
                <span><strong>${this.esc(myName)}</strong>：${this.esc(myTxt)}</span>
                <span><strong>${this.esc(partnerName)}</strong>：${this.esc(pTxt)}</span>
              </div>
            </div>
          `;
        })
        .join('');

      this.cardEl.innerHTML = `
        <div class="wyr-score-hero">
          <div class="wyr-score-pct">${pct}%</div>
          <div class="wyr-score-sub">${verdict} (${matchCount}/${this.records.length})</div>
        </div>
        <div class="wyr-summary-list">${rowsHtml}</div>
        <div class="pg-result-actions" style="margin-top:10px;">
          <button type="button" class="tl-glass-btn primary" id="wyr-rematch" ${this.isGenerating ? 'disabled' : ''}>
            ${
              this.isGenerating
                ? tx('🤖 生成新题中…', '🤖 Membuat soal…')
                : isAiEnabled()
                  ? tx('✨ AI 再出 5 题', '✨ 5 Soal AI Baru')
                  : PARTY_TEXT.playAgain()
            }
          </button>
          <button type="button" class="tl-glass-btn" id="wyr-back-lobby" ${this.isGenerating ? 'disabled' : ''}>
            ⚙️ ${tx('换风格 / 设置', 'Gaya / AI')}
          </button>
          <button type="button" class="tl-glass-btn" data-wyr-exit>${PARTY_TEXT.exitTabletop()}</button>
        </div>
      `;
    } else {
      const q = this.getCurrentQuestion();
      const isRev = this.phase === 'revealed';
      const matched = isRev && this.myChoice === this.partnerChoice;
      const isLast = this.qIndex + 1 >= this.questionIds.length;

      this.lounge.setTitle(`${PARTY_TEXT.wyrTitle()} (${this.qIndex + 1}/${this.questionIds.length})`);
      if (isRev) {
        this.lounge.setOpponent(
          partnerName,
          matched ? 'happy' : 'smirk',
          matched ? '💘 ' + tx('同频！', 'Sama!') : '😆 ' + tx('互补！', 'Beda!')
        );
      } else {
        this.lounge.setOpponent(
          partnerName,
          this.partnerLocked ? 'locked' : 'thinking',
          this.partnerLocked ? PARTY_TEXT.loungeLocked() : PARTY_TEXT.partnerThinking()
        );
      }

      const badgeFor = (opt: 'A' | 'B') => {
        if (!isRev) {
          return this.myChoice === opt ? `<span class="wyr-pick-tag mine">${this.esc(myName)} ✓</span>` : '';
        }
        const tags: string[] = [];
        if (this.myChoice === opt) tags.push(`<span class="wyr-pick-tag mine">${this.esc(myName)}</span>`);
        if (this.partnerChoice === opt) tags.push(`<span class="wyr-pick-tag partner">${this.esc(partnerName)}</span>`);
        return `<div class="wyr-pick-tags">${tags.join('')}</div>`;
      };

      this.lounge.bottomStatusEl.innerHTML = !isRev
        ? `<span>${this.myChoice ? PARTY_TEXT.wyrLockedSelf() : tx('👇 点击上方 A 或 B 悄悄锁定选择', '👇 Pilih A atau B secara rahasia')}</span>`
        : `<span>${matched ? PARTY_TEXT.wyrMatchYes() : PARTY_TEXT.wyrMatchNo()}</span>`;

      const sourceBadge =
        this.questionSource === 'ai'
          ? `<span class="wyr-source-pill ai">🤖 DeepSeek AI</span>`
          : `<span class="wyr-source-pill local">📚 ${tx('经典题库', 'Lokal')}</span>`;

      this.cardEl.innerHTML = `
        <div class="wyr-q-card">
          <div class="wyr-q-badges">
            <span class="wyr-cat-pill">${this.esc(tx(q.categoryZh, q.categoryId))}</span>
            ${sourceBadge}
          </div>
          <div class="wyr-prompt-zh">${this.esc(q.promptZh)}</div>
          <div class="wyr-prompt-id">${this.esc(q.promptId)}</div>
        </div>

        <div class="wyr-options-grid">
          <button type="button" class="wyr-opt-btn opt-a${this.myChoice === 'A' ? ' picked' : ''}${isRev && this.partnerChoice === 'A' ? ' partner-picked' : ''}" data-wyr-pick="A" ${this.myChoice !== null ? 'disabled' : ''}>
            <span class="wyr-opt-letter">A</span>
            <span class="wyr-opt-icon">${this.esc(q.aIcon)}</span>
            <span class="wyr-opt-zh">${this.esc(q.aZh)}</span>
            <span class="wyr-opt-id">${this.esc(q.aId)}</span>
            ${badgeFor('A')}
          </button>
          <button type="button" class="wyr-opt-btn opt-b${this.myChoice === 'B' ? ' picked' : ''}${isRev && this.partnerChoice === 'B' ? ' partner-picked' : ''}" data-wyr-pick="B" ${this.myChoice !== null ? 'disabled' : ''}>
            <span class="wyr-opt-letter">B</span>
            <span class="wyr-opt-icon">${this.esc(q.bIcon)}</span>
            <span class="wyr-opt-zh">${this.esc(q.bZh)}</span>
            <span class="wyr-opt-id">${this.esc(q.bId)}</span>
            ${badgeFor('B')}
          </button>
        </div>

        ${
          !isRev
            ? `
          <div class="wyr-blind-bar">
            <span>${this.myChoice ? PARTY_TEXT.wyrLockedSelf() : tx('👇 点击上方 A 或 B 悄悄锁定选择', '👇 Pilih A atau B secara rahasia')}</span>
            <span class="wyr-partner-badge ${this.partnerLocked ? 'done' : ''}">
              ${this.partnerLocked ? PARTY_TEXT.wyrPartnerDone() : PARTY_TEXT.wyrPartnerThinking()}
            </span>
          </div>
        `
            : `
          <div class="wyr-reveal-box ${matched ? 'match' : 'diff'}">
            <div class="wyr-reveal-msg">${matched ? PARTY_TEXT.wyrMatchYes() : PARTY_TEXT.wyrMatchNo()}</div>
            <button type="button" class="tl-glass-btn primary" id="wyr-next-btn">${isLast ? PARTY_TEXT.wyrViewResult() : PARTY_TEXT.wyrNextQ()}</button>
          </div>
        `
        }
      `;
    }

    this.cardEl.querySelector('[data-wyr-close]')?.addEventListener('click', () => this.close(false));
    this.cardEl.querySelectorAll('[data-wyr-exit]').forEach((el) =>
      el.addEventListener('click', () => this.close(true))
    );
    this.cardEl.querySelectorAll<HTMLButtonElement>('[data-wyr-style]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextStyle = btn.dataset.wyrStyle as WyrStyleId;
        if (!nextStyle || nextStyle === this.selectedStyle) return;
        this.selectedStyle = nextStyle;
        this.hooks.onPlayPop(540);
        this.render();
      });
    });
    this.cardEl.querySelector('#wyr-start-ai-btn')?.addEventListener('click', () => {
      void this.startNewGame(true);
    });
    this.cardEl.querySelector('#wyr-start-local-btn')?.addEventListener('click', () => {
      void this.startNewGame(false);
    });
    this.cardEl.querySelector('#wyr-rematch')?.addEventListener('click', () => {
      void this.startNewGame(true);
    });
    this.cardEl.querySelector('#wyr-back-lobby')?.addEventListener('click', () => {
      this.phase = 'lobby';
      this.render();
    });
    this.cardEl.querySelector('#wyr-next-btn')?.addEventListener('click', () => this.advanceNext(true));
    this.cardEl.querySelectorAll<HTMLButtonElement>('[data-wyr-pick]').forEach((btn) => {
      btn.addEventListener('click', () => this.pickChoice(btn.dataset.wyrPick as 'A' | 'B'));
    });

    // AI Settings panel bindings
    this.cardEl.querySelector('#wyr-ai-cfg-toggle')?.addEventListener('click', () => {
      this.settingsOpen = !this.settingsOpen;
      this.hooks.onPlayPop(500);
      this.render();
    });
    this.cardEl.querySelector('#wyr-ai-save-btn')?.addEventListener('click', () => {
      const cfg = loadAiConfig();
      const enableChk = this.cardEl.querySelector<HTMLInputElement>('#wyr-ai-enable-chk');
      const keyInput = this.cardEl.querySelector<HTMLInputElement>('#wyr-ai-key-input');
      const nextKey = (keyInput?.value ?? '').trim();
      saveAiConfig({
        ...cfg,
        enabled: enableChk ? enableChk.checked : true,
        customApiKey: nextKey,
      });
      this.hooks.onPlayPop(660);
      this.hooks.onToast(
        nextKey
          ? tx('✅ 已保存自定义 DeepSeek API Key！', '✅ DeepSeek API Key kustom tersimpan!')
          : tx('✅ 已保存设置（当前使用内置默认 Key）！', '✅ Pengaturan tersimpan (pakai Key bawaan)!')
      );
      this.render();
    });
    this.cardEl.querySelector('#wyr-ai-clear-btn')?.addEventListener('click', () => {
      const cfg = loadAiConfig();
      saveAiConfig({
        ...cfg,
        enabled: true,
        customApiKey: '',
      });
      this.hooks.onPlayPop(580);
      this.hooks.onToast(
        tx('🔄 已清除自定义 Key，恢复使用内置默认 DeepSeek Key！', '🔄 Key kustom dihapus, kembali ke Key bawaan!')
      );
      this.render();
    });
  }

  private esc(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  private escAttr(s: string): string {
    return this.esc(s).replace(/"/g, '&quot;');
  }
}
