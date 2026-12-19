import {
  countClueUnits,
  isWordGuessCorrect,
  MAX_CLUE_ID_WORDS,
  MAX_CLUE_ZH_CHARS,
  pickRandomWordCard,
  pickRandomWordPair,
  validateClueInput,
  WORD_CATEGORY_LABELS,
  type BilingualWordCard,
  type BilingualWordPair,
  type WordPairCategory,
} from '../data/wordGameData';
import { getAppLang, tx } from '../i18n';
import { generateBilingualWordPairWithAi, isAiEnabled } from './deepseek';

export type WordGameSlot = 'host' | 'guest';
export type WordGameMode = 'undercover' | 'describe_guess';
export type WordGamePhase = 'lobby' | 'describing' | 'voting' | 'guessing' | 'reveal';
export type UndercoverVote = 'same' | 'diff';

export interface WordGameDescEntry {
  slot: WordGameSlot;
  senderName: string;
  round: number; // 1 or 2
  text: string;
  masked: boolean;
  at: number;
}

export interface WordGameGuessEntry {
  senderName: string;
  text: string;
  correct: boolean;
  at: number;
}

export type WordGameMsg =
  | {
      k: 'start_undercover';
      gameId: string;
      roundNo: number;
      category: WordPairCategory;
      firstTurn: WordGameSlot;
      /** Only the recipient's OWN card is ever sent. Starter keeps their card private until voting ends! */
      recipientCard: BilingualWordCard;
      fromAi: boolean;
      starterName: string;
    }
  | {
      k: 'start_describe';
      gameId: string;
      roundNo: number;
      category: WordPairCategory;
      describerSlot: WordGameSlot;
      /** Sent ONLY if the recipient is the describer (so guesser never receives the secret word). */
      describerCard?: BilingualWordCard;
      fromAi: boolean;
      starterName: string;
    }
  | {
      k: 'desc';
      gameId: string;
      entry: WordGameDescEntry;
      nextTurn?: WordGameSlot | null;
      nextPhase?: WordGamePhase;
    }
  | {
      k: 'vote';
      gameId: string;
      slot: WordGameSlot;
      vote: UndercoverVote;
      /** Revealed atomically only inside the committed vote packet. */
      myCard: BilingualWordCard;
    }
  | {
      k: 'buzz';
      gameId: string;
      slot: WordGameSlot;
      buzzerName: string;
      /** Committed atomically when buzzer triggers early guess that words are DIFFERENT. */
      myCard: BilingualWordCard;
    }
  | {
      k: 'buzz_resolve';
      gameId: string;
      slot: WordGameSlot;
      /** Partner reveals their card only AFTER receiving the committed buzz packet. */
      myCard: BilingualWordCard;
    }
  | {
      k: 'guess';
      gameId: string;
      text: string;
      senderName: string;
    }
  | {
      k: 'guess_result';
      gameId: string;
      entry: WordGameGuessEntry;
      attemptsLeft: number;
      finished: boolean;
      won: boolean;
      revealCard?: BilingualWordCard;
      chemistryDelta?: number;
    }
  | {
      k: 'exit';
      gameId: string | null;
      byName: string;
    };

export interface WordGameHooks {
  getRole: () => 'solo' | 'host' | 'guest';
  isConnected: () => boolean;
  getLocalName: () => string;
  getPartnerName: () => string;
  sendPacket: (msg: WordGameMsg) => void;
  onToast: (msg: string) => void;
  onPlayPop: (pitch?: number) => void;
  onPlayCelebration: () => void;
  onSystemChat: (text: string, celebration?: boolean) => void;
}

interface ActiveState {
  gameId: string;
  mode: WordGameMode;
  phase: WordGamePhase;
  roundNo: number;
  category: WordPairCategory;
  fromAi: boolean;
  // Local player's own private secret card (never sent before reveal)
  myCard: BilingualWordCard | null;
  // Partner's card (ONLY populated once reveal phase begins!)
  partnerCard: BilingualWordCard | null;
  cardRevealed: boolean;
  // Mode A state
  turnSlot: WordGameSlot;
  firstTurn: WordGameSlot;
  descriptions: WordGameDescEntry[];
  myVote: UndercoverVote | null;
  partnerVote: UndercoverVote | null;
  buzzerSlot: WordGameSlot | null;
  buzzerName: string;
  isSameOutcome: boolean | null;
  myScore: number;
  partnerScore: number;
  myDeltaLast: number;
  partnerDeltaLast: number;
  clueWarning: string;
  // Mode B state
  describerSlot: WordGameSlot;
  guesses: WordGameGuessEntry[];
  attemptsLeft: number;
  guessWon: boolean | null;
  // Lobby / UI
  pendingAiPair: { pair: BilingualWordPair; fromAi: boolean } | null;
  generatingAi: boolean;
  lastDescriberSlot: WordGameSlot | null;
}

export class WordGameManager {
  private hooks: WordGameHooks;
  private overlay: HTMLDivElement;
  private cardEl: HTMLDivElement;
  private isOpen = false;
  private state: ActiveState;

  constructor(hooks: WordGameHooks) {
    this.hooks = hooks;
    this.state = this.createEmptyState();

    this.overlay = document.createElement('div');
    this.overlay.className = 'modal-overlay hidden';
    this.overlay.id = 'word-game-modal';
    this.cardEl = document.createElement('div');
    this.cardEl.className = 'modal-card wg-modal-card';
    this.overlay.appendChild(this.cardEl);
    this.overlay.addEventListener('click', (e) => {
      if (e.target === this.overlay) this.close();
    });
    document.body.appendChild(this.overlay);
  }

  private createEmptyState(): ActiveState {
    return {
      gameId: '',
      mode: 'undercover',
      phase: 'lobby',
      roundNo: 1,
      category: 'food',
      fromAi: false,
      myCard: null,
      partnerCard: null,
      cardRevealed: false,
      turnSlot: 'host',
      firstTurn: 'host',
      descriptions: [],
      myVote: null,
      partnerVote: null,
      buzzerSlot: null,
      buzzerName: '',
      isSameOutcome: null,
      myScore: 0,
      partnerScore: 0,
      myDeltaLast: 0,
      partnerDeltaLast: 0,
      clueWarning: '',
      describerSlot: 'host',
      guesses: [],
      attemptsLeft: 3,
      guessWon: null,
      pendingAiPair: null,
      generatingAi: false,
      lastDescriberSlot: null,
    };
  }

  private getMySlot(): WordGameSlot {
    return this.hooks.getRole() === 'guest' ? 'guest' : 'host';
  }

  private getPartnerSlot(): WordGameSlot {
    return this.getMySlot() === 'host' ? 'guest' : 'host';
  }

  private isOnline(): boolean {
    return this.hooks.isConnected() && this.hooks.getRole() !== 'solo';
  }

  public get openState(): boolean {
    return this.isOpen;
  }

  public open(): void {
    this.isOpen = true;
    this.overlay.classList.remove('hidden');
    this.render();
  }

  public close(): void {
    this.isOpen = false;
    this.overlay.classList.add('hidden');
  }

  public refreshLanguage(): void {
    if (this.isOpen) this.render();
  }

  private formatCardText(card: BilingualWordCard): string {
    const lang = getAppLang();
    if (lang === 'id') return card.id;
    if (lang === 'bi') return `${card.zh} / ${card.id}`;
    return `${card.zh} · ${card.id}`;
  }

  private escape(raw: string): string {
    return raw
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  private getCategoryBadge(cat: WordPairCategory): string {
    const meta = WORD_CATEGORY_LABELS[cat] ?? WORD_CATEGORY_LABELS.daily_id;
    return `${meta.icon} ${tx(meta.zh, meta.id)}`;
  }

  // ==================== START ROUNDS ====================

  private async handleGenerateAiPair(): Promise<void> {
    if (this.state.generatingAi) return;
    this.state.generatingAi = true;
    this.render();
    try {
      const excludeZh = this.state.pendingAiPair?.pair.a.zh;
      const res = await generateBilingualWordPairWithAi(excludeZh);
      this.state.pendingAiPair = res;
      this.hooks.onPlayPop(res.fromAi ? 760 : 540);
      this.hooks.onToast(
        res.fromAi
          ? tx('✨ AI 已生成新双语词对！点击开始体验吧', '✨ AI berhasil membuat pasangan kata baru!')
          : tx('📚 AI 暂不可用，已为你从本地词库随机抽好一组！', '📚 AI tidak tersedia, memilih dari kamus lokal!')
      );
    } finally {
      this.state.generatingAi = false;
      this.render();
    }
  }

  private startUndercoverRound(): void {
    const pairObj = this.state.pendingAiPair ?? { pair: pickRandomWordPair(), fromAi: false };
    this.state.pendingAiPair = null;
    const { pair, fromAi } = pairObj;

    const isSame = Math.random() < 0.5;
    const swap = Math.random() < 0.5;
    const myCard: BilingualWordCard = swap ? pair.b : pair.a;
    const partnerCard: BilingualWordCard = isSame ? myCard : swap ? pair.a : pair.b;

    const mySlot = this.getMySlot();
    const firstTurn: WordGameSlot = this.isOnline()
      ? Math.random() < 0.5
        ? 'host'
        : 'guest'
      : mySlot;
    const gameId = `wg_u_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const nextRoundNo = this.state.phase === 'lobby' ? 1 : this.state.roundNo + 1;

    this.state = {
      ...this.state,
      gameId,
      mode: 'undercover',
      phase: 'describing',
      roundNo: nextRoundNo,
      category: pair.category,
      fromAi,
      myCard,
      partnerCard: this.isOnline() ? null : partnerCard, // Solo keeps partner mock card for local reveal
      cardRevealed: false,
      turnSlot: firstTurn,
      firstTurn,
      descriptions: [],
      myVote: null,
      partnerVote: null,
      buzzerSlot: null,
      buzzerName: '',
      isSameOutcome: this.isOnline() ? null : isSame,
      myDeltaLast: 0,
      partnerDeltaLast: 0,
      clueWarning: '',
    };

    if (this.isOnline()) {
      // Anti-cheat: send ONLY the partner's assigned card!
      this.hooks.sendPacket({
        k: 'start_undercover',
        gameId,
        roundNo: nextRoundNo,
        category: pair.category,
        firstTurn,
        recipientCard: partnerCard,
        fromAi,
        starterName: this.hooks.getLocalName(),
      });
    }

    this.hooks.onPlayPop(620);
    this.render();
  }

  private startDescribeGuessRound(forcedDescriber?: WordGameSlot): void {
    const pairObj = this.state.pendingAiPair;
    this.state.pendingAiPair = null;

    let card: BilingualWordCard;
    let category: WordPairCategory;
    let fromAi = false;
    if (pairObj) {
      card = Math.random() < 0.5 ? pairObj.pair.a : pairObj.pair.b;
      category = pairObj.pair.category;
      fromAi = pairObj.fromAi;
    } else {
      const picked = pickRandomWordCard();
      card = picked.card;
      category = picked.category;
    }

    const mySlot = this.getMySlot();
    const partnerSlot = this.getPartnerSlot();
    let describerSlot: WordGameSlot;
    if (!this.isOnline()) {
      describerSlot = mySlot;
    } else if (forcedDescriber) {
      describerSlot = forcedDescriber;
    } else if (this.state.lastDescriberSlot) {
      describerSlot = this.state.lastDescriberSlot === 'host' ? 'guest' : 'host';
    } else {
      describerSlot = Math.random() < 0.5 ? 'host' : 'guest';
    }

    const gameId = `wg_d_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const nextRoundNo = this.state.phase === 'lobby' ? 1 : this.state.roundNo + 1;
    const amDescriber = describerSlot === mySlot;

    this.state = {
      ...this.state,
      gameId,
      mode: 'describe_guess',
      phase: 'guessing',
      roundNo: nextRoundNo,
      category,
      fromAi,
      myCard: amDescriber ? card : null,
      partnerCard: null,
      cardRevealed: false,
      descriptions: [],
      guesses: [],
      attemptsLeft: 3,
      guessWon: null,
      describerSlot,
      lastDescriberSlot: describerSlot,
      myDeltaLast: 0,
      partnerDeltaLast: 0,
      clueWarning: '',
    };

    if (this.isOnline()) {
      // Anti-cheat: include describerCard ONLY if partner is the describer!
      this.hooks.sendPacket({
        k: 'start_describe',
        gameId,
        roundNo: nextRoundNo,
        category,
        describerSlot,
        describerCard: describerSlot === partnerSlot ? card : undefined,
        fromAi,
        starterName: this.hooks.getLocalName(),
      });
    }

    this.hooks.onPlayPop(620);
    this.render();
  }

  // ==================== ACTIONS ====================

  private formatClueError(reason: string, hitWord?: string): string {
    switch (reason) {
      case 'too_long_zh':
        return tx(
          `⚠️ 线索太长啦！中文最多 ${MAX_CLUE_ZH_CHARS} 个字`,
          `⚠️ Terlalu panjang! Maks ${MAX_CLUE_ZH_CHARS} huruf Mandarin`
        );
      case 'too_long_id':
        return tx(
          `⚠️ 线索太长啦！印尼语最多 ${MAX_CLUE_ID_WORDS} 个单词`,
          `⚠️ Terlalu panjang! Maks ${MAX_CLUE_ID_WORDS} kata Bahasa Indonesia`
        );
      case 'secret_word':
        return tx(
          `🚫 拦截！线索不能包含原词「${hitWord ?? ''}」`,
          `🚫 Diblokir! Tidak boleh menyebut kata asli "${hitWord ?? ''}"`
        );
      case 'taboo_word':
        return tx(
          `🚫 触碰禁语！不能包含「${hitWord ?? ''}」，请换个线索～`,
          `🚫 Kata terlarang "${hitWord ?? ''}"! Ganti petunjuk lain ya~`
        );
      default:
        return tx('⚠️ 请输入极简线索', '⚠️ Silakan masukkan petunjuk singkat');
    }
  }

  private submitDescription(rawText: string): boolean {
    const clean = rawText.trim();
    if (!clean) return false;
    if (!this.state.myCard) return false;

    const check = validateClueInput(clean, this.state.myCard);
    if (!check.ok) {
      const msg = this.formatClueError(check.reason ?? 'empty', check.hitWord);
      this.state.clueWarning = msg;
      this.hooks.onPlayPop(320);
      this.hooks.onToast(msg);
      this.render();
      return false;
    }

    this.state.clueWarning = '';
    const mySlot = this.getMySlot();
    const partnerSlot = this.getPartnerSlot();

    if (this.state.mode === 'undercover') {
      if (this.state.phase !== 'describing') return false;
      if (this.isOnline() && this.state.turnSlot !== mySlot) return false;

      const myCount = this.state.descriptions.filter((d) => d.slot === mySlot).length;
      const entry: WordGameDescEntry = {
        slot: mySlot,
        senderName: this.hooks.getLocalName(),
        round: Math.min(2, myCount + 1),
        text: clean,
        masked: false,
        at: Date.now(),
      };
      this.state.descriptions.push(entry);

      let nextPhase: WordGamePhase = 'describing';
      let nextTurn: WordGameSlot | null = partnerSlot;

      if (this.isOnline()) {
        if (this.state.descriptions.length >= 4) {
          nextPhase = 'voting';
          nextTurn = null;
        }
        this.state.phase = nextPhase;
        if (nextTurn) this.state.turnSlot = nextTurn;
        this.hooks.sendPacket({
          k: 'desc',
          gameId: this.state.gameId,
          entry,
          nextTurn,
          nextPhase,
        });
      } else {
        // Solo practice: move to voting after 2 descriptions
        if (this.state.descriptions.length >= 2) {
          this.state.phase = 'voting';
        }
      }

      this.hooks.onPlayPop(580);
      this.render();
      return true;
    }

    // Mode B: describer sends 1-2 minimal clues (also taboo-checked!)
    if (this.state.mode === 'describe_guess' && this.state.phase === 'guessing') {
      if (this.state.describerSlot !== mySlot) return false;
      if (this.state.descriptions.length >= 2) return false;
      const entry: WordGameDescEntry = {
        slot: mySlot,
        senderName: this.hooks.getLocalName(),
        round: this.state.descriptions.length + 1,
        text: clean,
        masked: false,
        at: Date.now(),
      };
      this.state.descriptions.push(entry);
      if (this.isOnline()) {
        this.hooks.sendPacket({
          k: 'desc',
          gameId: this.state.gameId,
          entry,
          nextPhase: 'guessing',
        });
      }
      this.hooks.onPlayPop(600);
      this.render();
      return true;
    }
    return false;
  }

  private submitBuzzDiff(): void {
    if (this.state.mode !== 'undercover' || this.state.phase !== 'describing') return;
    if (this.state.buzzerSlot || !this.state.myCard) return;

    const mySlot = this.getMySlot();
    this.state.buzzerSlot = mySlot;
    this.state.buzzerName = this.hooks.getLocalName();
    this.state.clueWarning = '';

    if (this.isOnline()) {
      this.hooks.sendPacket({
        k: 'buzz',
        gameId: this.state.gameId,
        slot: mySlot,
        buzzerName: this.state.buzzerName,
        myCard: this.state.myCard,
      });
      this.hooks.onPlayPop(760);
      this.hooks.onToast(
        tx('🚨 已提前拍灯！等待对方亮出真词结算…', '🚨 Bel ditekan! Menunggu kartu lawan terbuka…')
      );
      this.render();
    } else {
      // Solo practice: resolve immediately against mock partnerCard
      this.finalizeBuzzReveal();
    }
  }

  private finalizeBuzzReveal(): void {
    if (!this.state.myCard || !this.state.partnerCard || !this.state.buzzerSlot) return;
    const isSame =
      this.state.myCard.zh === this.state.partnerCard.zh &&
      this.state.myCard.id.toLowerCase() === this.state.partnerCard.id.toLowerCase();
    this.state.isSameOutcome = isSame;
    this.state.phase = 'reveal';

    const mySlot = this.getMySlot();
    const iBuzzed = this.state.buzzerSlot === mySlot;
    const buzzCorrect = !isSame; // Buzzing asserts "our words are DIFFERENT"

    let myDelta = 0;
    let partnerDelta = 0;
    if (buzzCorrect) {
      if (iBuzzed) myDelta = 2;
      else partnerDelta = 2;
    } else {
      if (iBuzzed) {
        myDelta = -1;
        partnerDelta = 1;
      } else {
        myDelta = 1;
        partnerDelta = -1;
      }
    }

    this.state.myDeltaLast = myDelta;
    this.state.partnerDeltaLast = partnerDelta;
    this.state.myScore += myDelta;
    this.state.partnerScore += partnerDelta;

    if (buzzCorrect) this.hooks.onPlayCelebration();
    else this.hooks.onPlayPop(380);

    const summary = buzzCorrect
      ? tx(
          `🚨 ${this.state.buzzerName} 提前拍灯猜异词成功！独得 +2 分！「${this.state.myCard.zh}」vs「${this.state.partnerCard.zh}」`,
          `🚨 ${this.state.buzzerName} benar menekan bel (kata beda)! +2 poin!`
        )
      : tx(
          `💥 ${this.state.buzzerName} 提前拍灯失误！其实是同词「${this.state.myCard.zh}」，拍灯者 -1、对方 +1`,
          `💥 ${this.state.buzzerName} salah tekan bel! Ternyata kata sama "${this.state.myCard.id}".`
        );
    this.hooks.onSystemChat(summary, buzzCorrect);
    this.render();
  }

  private submitVote(vote: UndercoverVote): void {
    if (this.state.phase !== 'voting' || this.state.myVote || !this.state.myCard) return;
    this.state.myVote = vote;

    if (this.isOnline()) {
      this.hooks.sendPacket({
        k: 'vote',
        gameId: this.state.gameId,
        slot: this.getMySlot(),
        vote,
        myCard: this.state.myCard,
      });
      if (this.state.partnerVote && this.state.partnerCard) {
        this.finalizeUndercoverReveal();
      } else {
        this.hooks.onPlayPop(520);
        this.render();
      }
    } else {
      // Solo practice: simulate partner agreeing with truth
      const truthSame = this.state.isSameOutcome ?? true;
      this.state.partnerVote = truthSame ? 'same' : 'diff';
      this.finalizeUndercoverReveal();
    }
  }

  private finalizeUndercoverReveal(): void {
    if (!this.state.myCard || !this.state.partnerCard || !this.state.myVote || !this.state.partnerVote) return;
    const isSame =
      this.state.myCard.zh === this.state.partnerCard.zh &&
      this.state.myCard.id.toLowerCase() === this.state.partnerCard.id.toLowerCase();
    this.state.isSameOutcome = isSame;
    this.state.phase = 'reveal';

    const expected: UndercoverVote = isSame ? 'same' : 'diff';
    const myDelta = this.state.myVote === expected ? 1 : 0;
    const partnerDelta = this.state.partnerVote === expected ? 1 : 0;
    this.state.myDeltaLast = myDelta;
    this.state.partnerDeltaLast = partnerDelta;
    this.state.myScore += myDelta;
    this.state.partnerScore += partnerDelta;

    if (myDelta + partnerDelta > 0) {
      this.hooks.onPlayCelebration();
    } else {
      this.hooks.onPlayPop(440);
    }

    const summary = isSame
      ? tx(
          `🤝 揭晓：你们拿到的是同一个词「${this.state.myCard.zh} / ${this.state.myCard.id}」！`,
          `🤝 Hasil: Kata kalian SAMA "${this.state.myCard.id} / ${this.state.myCard.zh}"!`
        )
      : tx(
          `🕵️ 揭晓：你们拿到的是不同词！「${this.state.myCard.zh} / ${this.state.myCard.id}」vs「${this.state.partnerCard.zh} / ${this.state.partnerCard.id}」`,
          `🕵️ Hasil: Kata kalian BEDA! "${this.state.myCard.id}" vs "${this.state.partnerCard.id}"`
        );
    this.hooks.onSystemChat(summary, myDelta + partnerDelta === 2);
    this.render();
  }

  private submitGuess(rawText: string): void {
    const clean = rawText.trim();
    if (!clean || this.state.mode !== 'describe_guess' || this.state.phase !== 'guessing') return;
    if (this.state.attemptsLeft <= 0) return;

    if (this.isOnline()) {
      // Online: send guess to Describer (only Describer knows the secret word)
      if (this.state.describerSlot === this.getMySlot()) return;
      this.hooks.sendPacket({
        k: 'guess',
        gameId: this.state.gameId,
        text: clean,
        senderName: this.hooks.getLocalName(),
      });
      this.hooks.onPlayPop(540);
      return;
    }

    // Solo practice: validate locally
    if (!this.state.myCard) return;
    this.evaluateGuessAsDescriber(clean, this.hooks.getLocalName());
  }

  private evaluateGuessAsDescriber(guessText: string, senderName: string): void {
    if (!this.state.myCard || this.state.phase !== 'guessing') return;
    const correct = isWordGuessCorrect(guessText, this.state.myCard);
    const nextAttempts = correct ? this.state.attemptsLeft : Math.max(0, this.state.attemptsLeft - 1);
    const finished = correct || nextAttempts === 0;
    const delta = correct ? 1 : 0;

    const entry: WordGameGuessEntry = {
      senderName,
      text: guessText,
      correct,
      at: Date.now(),
    };
    this.state.guesses.push(entry);
    this.state.attemptsLeft = nextAttempts;

    if (finished) {
      this.state.phase = 'reveal';
      this.state.guessWon = correct;
      this.state.myDeltaLast = delta;
      this.state.partnerDeltaLast = delta;
      this.state.myScore += delta;
      this.state.partnerScore += delta;
      if (correct) this.hooks.onPlayCelebration();
      else this.hooks.onPlayPop(420);
      this.hooks.onSystemChat(
        correct
          ? tx(
              `🎉 猜对啦！答案是「${this.state.myCard.zh} / ${this.state.myCard.id}」，双方各 +1 分！`,
              `🎉 Benar! Jawabannya "${this.state.myCard.id} / ${this.state.myCard.zh}", masing-masing +1!`
            )
          : tx(
              `💡 机会用尽，揭晓答案：「${this.state.myCard.zh} / ${this.state.myCard.id}」`,
              `💡 Kesempatan habis! Jawabannya: "${this.state.myCard.id} / ${this.state.myCard.zh}"`
            ),
        correct
      );
    } else {
      this.hooks.onPlayPop(480);
    }

    if (this.isOnline()) {
      this.hooks.sendPacket({
        k: 'guess_result',
        gameId: this.state.gameId,
        entry,
        attemptsLeft: nextAttempts,
        finished,
        won: correct,
        revealCard: finished ? this.state.myCard : undefined,
        chemistryDelta: finished ? delta : undefined,
      });
    }

    this.render();
  }

  private returnToLobby(broadcast = true): void {
    const myScore = this.state.myScore;
    const partnerScore = this.state.partnerScore;
    const mode = this.state.mode;
    if (broadcast && this.isOnline() && this.state.gameId) {
      this.hooks.sendPacket({
        k: 'exit',
        gameId: this.state.gameId,
        byName: this.hooks.getLocalName(),
      });
    }
    this.state = {
      ...this.createEmptyState(),
      myScore,
      partnerScore,
      mode,
    };
    this.render();
  }

  // ==================== INCOMING MQTT ====================

  public handleMessage(msg: WordGameMsg): void {
    switch (msg.k) {
      case 'start_undercover': {
        this.state = {
          ...this.state,
          gameId: msg.gameId,
          mode: 'undercover',
          phase: 'describing',
          roundNo: msg.roundNo,
          category: msg.category,
          fromAi: msg.fromAi,
          myCard: msg.recipientCard,
          partnerCard: null,
          cardRevealed: false,
          turnSlot: msg.firstTurn,
          firstTurn: msg.firstTurn,
          descriptions: [],
          myVote: null,
          partnerVote: null,
          buzzerSlot: null,
          buzzerName: '',
          isSameOutcome: null,
          myDeltaLast: 0,
          partnerDeltaLast: 0,
          clueWarning: '',
        };
        this.hooks.onPlayPop(660);
        this.hooks.onToast(
          tx(
            `🕵️ ${msg.starterName} 发起了「谁是词王」第 ${msg.roundNo} 轮！`,
            `🕵️ ${msg.starterName} memulai ronde ${msg.roundNo} "Tebak Kata"!`
          )
        );
        this.open();
        break;
      }
      case 'start_describe': {
        const amDescriber = msg.describerSlot === this.getMySlot();
        this.state = {
          ...this.state,
          gameId: msg.gameId,
          mode: 'describe_guess',
          phase: 'guessing',
          roundNo: msg.roundNo,
          category: msg.category,
          fromAi: msg.fromAi,
          myCard: amDescriber ? msg.describerCard ?? null : null,
          partnerCard: null,
          cardRevealed: false,
          describerSlot: msg.describerSlot,
          lastDescriberSlot: msg.describerSlot,
          descriptions: [],
          guesses: [],
          attemptsLeft: 3,
          guessWon: null,
          myDeltaLast: 0,
          partnerDeltaLast: 0,
          clueWarning: '',
        };
        this.hooks.onPlayPop(660);
        this.hooks.onToast(
          tx(
            `💡 ${msg.starterName} 发起了「你描述我猜」第 ${msg.roundNo} 轮！`,
            `💡 ${msg.starterName} memulai ronde ${msg.roundNo} "Jelaskan & Tebak"!`
          )
        );
        this.open();
        break;
      }
      case 'desc': {
        if (msg.gameId !== this.state.gameId) return;
        this.state.descriptions.push(msg.entry);
        if (msg.nextTurn) this.state.turnSlot = msg.nextTurn;
        if (msg.nextPhase) this.state.phase = msg.nextPhase;
        this.hooks.onPlayPop(600);
        this.render();
        break;
      }
      case 'vote': {
        if (msg.gameId !== this.state.gameId) return;
        this.state.partnerVote = msg.vote;
        this.state.partnerCard = msg.myCard;
        if (this.state.myVote) {
          this.finalizeUndercoverReveal();
        } else {
          this.hooks.onToast(
            tx('🗳️ 伙伴已完成投票，轮到你揭晓答案啦！', '🗳️ Pasangan sudah memilih, giliranmu!')
          );
          this.render();
        }
        break;
      }
      case 'buzz': {
        if (msg.gameId !== this.state.gameId) return;
        if (this.state.buzzerSlot || !this.state.myCard) return;
        this.state.buzzerSlot = msg.slot;
        this.state.buzzerName = msg.buzzerName;
        this.state.partnerCard = msg.myCard;
        // Respond with own card so the buzzer also resolves identically
        this.hooks.sendPacket({
          k: 'buzz_resolve',
          gameId: this.state.gameId,
          slot: this.getMySlot(),
          myCard: this.state.myCard,
        });
        this.finalizeBuzzReveal();
        break;
      }
      case 'buzz_resolve': {
        if (msg.gameId !== this.state.gameId) return;
        if (!this.state.buzzerSlot) return;
        this.state.partnerCard = msg.myCard;
        this.finalizeBuzzReveal();
        break;
      }
      case 'guess': {
        if (msg.gameId !== this.state.gameId) return;
        if (this.state.describerSlot === this.getMySlot()) {
          this.evaluateGuessAsDescriber(msg.text, msg.senderName);
        }
        break;
      }
      case 'guess_result': {
        if (msg.gameId !== this.state.gameId) return;
        this.state.guesses.push(msg.entry);
        this.state.attemptsLeft = msg.attemptsLeft;
        if (msg.finished) {
          this.state.phase = 'reveal';
          this.state.guessWon = msg.won;
          if (msg.revealCard) this.state.myCard = msg.revealCard;
          const delta = msg.chemistryDelta ?? 0;
          this.state.myDeltaLast = delta;
          this.state.partnerDeltaLast = delta;
          this.state.myScore += delta;
          this.state.partnerScore += delta;
          if (msg.won) this.hooks.onPlayCelebration();
          else this.hooks.onPlayPop(420);
        } else {
          this.hooks.onPlayPop(480);
        }
        this.render();
        break;
      }
      case 'exit': {
        if (this.state.gameId && msg.gameId === this.state.gameId) {
          this.hooks.onToast(
            tx(`↩️ ${msg.byName} 返回了词王大厅`, `↩️ ${msg.byName} kembali ke lobi`)
          );
          this.returnToLobby(false);
        }
        break;
      }
    }
  }

  // ==================== RENDER ====================

  private render(): void {
    const s = this.state;
    const mySlot = this.getMySlot();
    const online = this.isOnline();
    const partnerName = this.hooks.getPartnerName() || tx('伙伴', 'Pasangan');

    this.cardEl.innerHTML = `
      <div class="modal-header wg-header">
        <div>
          <h3>🕵️ ${tx('双人谁是词王 · 禁语对抗版', "Who's the Word · Taboo")}</h3>
          <div class="wg-subtitle">
            ${online
              ? `🟢 ${tx(`已与 ${this.escape(partnerName)} 联机`, `Terhubung dengan ${this.escape(partnerName)}`)}`
              : `🟡 ${tx('单人练习 / 同屏体验模式', 'Mode latihan solo')}`}
            · 🏆 ${tx('我', 'Aku')} <strong>${s.myScore}</strong> : <strong>${s.partnerScore}</strong> ${this.escape(partnerName)}
          </div>
        </div>
        <button type="button" class="icon-close-btn" id="wg-close">✕</button>
      </div>

      <div class="wg-body">
        ${s.phase === 'lobby' ? this.renderLobby() : ''}
        ${s.phase === 'describing' ? this.renderUndercoverDescribing(mySlot, online) : ''}
        ${s.phase === 'voting' ? this.renderUndercoverVoting() : ''}
        ${s.phase === 'guessing' ? this.renderDescribeGuess(mySlot, online) : ''}
        ${s.phase === 'reveal' ? this.renderReveal() : ''}
      </div>
    `;

    this.bindEvents();
  }

  private renderLobby(): string {
    const s = this.state;
    const aiReady = isAiEnabled();
    const pendingPreview = s.pendingAiPair
      ? `<div class="wg-ai-ready">
          ${s.pendingAiPair.fromAi ? '✨ AI' : '📚'} ${tx('已备好下一局词对', 'Kata siap dipakai')}:
          <strong>${this.getCategoryBadge(s.pendingAiPair.pair.category)}</strong>
          ${!this.isOnline() ? `（${this.escape(s.pendingAiPair.pair.a.zh)} / ${this.escape(s.pendingAiPair.pair.b.zh)}）` : `（${tx('开局前保密', 'Rahasia hingga mulai')}）`}
        </div>`
      : '';

    return `
      <div class="wg-mode-grid">
        <button type="button" class="wg-mode-card ${s.mode === 'undercover' ? 'active' : ''}" data-wg-mode="undercover">
          <div class="wg-mode-icon">🕵️</div>
          <div class="wg-mode-title">${tx('模式 A：同词还是异词？（禁语卧底）', 'Mode A: Sama atau Beda? (Taboo)')}</div>
          <div class="wg-mode-desc">${tx('50% 同词/异词 · 禁语拦截 · 限4字/2词 · 支持🚨提前拍灯', '50% sama/beda · kata terlarang · maks 2 kata · bel cepat')}</div>
        </button>
        <button type="button" class="wg-mode-card ${s.mode === 'describe_guess' ? 'active' : ''}" data-wg-mode="describe_guess">
          <div class="wg-mode-icon">💡</div>
          <div class="wg-mode-title">${tx('模式 B：禁语你描述我猜（双语教学）', 'Mode B: Jelaskan & Tebak (Taboo)')}</div>
          <div class="wg-mode-desc">${tx('禁语+限词线索 · 3 次中印双语作答 · 猜中双方+1并互换', 'Petunjuk terbatas · 3 kesempatan · tukar peran')}</div>
        </button>
      </div>

      ${pendingPreview}

      <div class="wg-lobby-actions">
        ${aiReady
          ? `<button type="button" class="btn-warm" id="wg-ai-gen" ${s.generatingAi ? 'disabled' : ''}>
              ${s.generatingAi ? '⏳ ' + tx('AI 出题中...', 'Membuat kata...') : '✨ ' + tx('AI 生成新词对（含禁语）', 'Buat Kata AI (dgn Taboo)')}
            </button>`
          : `<div class="wg-ai-hint">📚 ${tx('内置 42 组双语禁语词库（配置 DeepSeek Key 解锁 AI 无限出题）', '42 pasang kata taboo bawaan (aktifkan DeepSeek Key untuk soal AI)')}</div>`}
        <button type="button" class="btn-primary wg-start-btn" id="wg-start-btn">
          🚀 ${s.mode === 'undercover'
            ? tx('开始「同词还是异词」', 'Mulai Sama atau Beda')
            : tx('开始「你描述我猜」', 'Mulai Jelaskan & Tebak')}
        </button>
      </div>
    `;
  }

  private renderTabooChips(card: BilingualWordCard): string {
    const zh = card.tabooZh ?? [];
    const id = card.tabooId ?? [];
    const all = [
      ...zh.map((w) => `<span class="wg-taboo-chip">${this.escape(w)}</span>`),
      ...id.map((w) => `<span class="wg-taboo-chip id">${this.escape(w)}</span>`),
    ];
    if (all.length === 0) return '';
    return `
      <div class="wg-taboo-box">
        <div class="wg-taboo-title">🚫 ${tx('禁语词（不可说出）', 'Kata Terlarang (Taboo)')}</div>
        <div class="wg-taboo-list">${all.join('')}</div>
      </div>
    `;
  }

  private renderSecretCard(): string {
    const s = this.state;
    if (!s.myCard) return '';
    return `
      <div class="wg-card-wrap">
        <button type="button" class="wg-secret-card ${s.cardRevealed ? 'revealed' : ''}" id="wg-flip-card">
          ${s.cardRevealed
            ? `<div class="wg-card-cat">${this.getCategoryBadge(s.category)}${s.fromAi ? ' · ✨ AI' : ''}</div>
               <div class="wg-card-zh">${this.escape(s.myCard.zh)}</div>
               <div class="wg-card-id">${this.escape(s.myCard.id)}</div>
               ${this.renderTabooChips(s.myCard)}
               <div class="wg-card-tip">${tx('再次点击收起防偷看', 'Ketuk lagi untuk sembunyikan')}</div>`
            : `<div class="wg-card-back-icon">👁️</div>
               <div class="wg-card-back-text">${tx('点击查看我的词卡与禁语', 'Lihat Kartu & Kata Terlarang')}</div>
               <div class="wg-card-tip">${this.getCategoryBadge(s.category)}</div>`}
        </button>
      </div>
    `;
  }

  private renderDescFeed(): string {
    const list = this.state.descriptions;
    if (list.length === 0) {
      return `<div class="wg-feed-empty">${tx('还没有描述，快来发送第一句线索吧～', 'Belum ada petunjuk, ayo kirim petunjuk pertama!')}</div>`;
    }
    return `
      <div class="wg-feed">
        ${list
          .map(
            (d) => `
          <div class="wg-feed-item ${d.slot === this.getMySlot() ? 'mine' : 'peer'}">
            <div class="wg-feed-meta">
              <strong>${this.escape(d.senderName)}</strong> · R${d.round}
              ${d.masked ? `<span class="wg-mask-tag">🔒 ${tx('已过滤原词', 'tersensor')}</span>` : ''}
            </div>
            <div class="wg-feed-text">${this.escape(d.text)}</div>
          </div>`
          )
          .join('')}
      </div>
    `;
  }

  private renderUndercoverDescribing(mySlot: WordGameSlot, online: boolean): string {
    const s = this.state;
    const isMyTurn = !online || s.turnSlot === mySlot;
    const total = online ? 4 : 2;
    const step = s.descriptions.length;
    const buzzPending = Boolean(s.buzzerSlot);

    return `
      <div class="wg-phase-bar">
        <span>🕵️ ${tx(`第 ${s.roundNo} 轮 · 极简线索`, `Ronde ${s.roundNo} · Petunjuk Singkat`)} (${step}/${total})</span>
        <button type="button" class="chip-btn" id="wg-back-lobby">↩ ${tx('大厅', 'Lobi')}</button>
      </div>

      ${this.renderSecretCard()}
      ${this.renderDescFeed()}

      ${s.clueWarning ? `<div class="wg-inline-warn">${this.escape(s.clueWarning)}</div>` : ''}

      ${buzzPending
        ? `<div class="wg-wait-banner">🚨 ${tx('已触发提前拍灯，正在结算双方真词…', 'Bel ditekan, membuka kartu…')}</div>`
        : `${isMyTurn
            ? `<div class="wg-clue-meta">
                <span>📏 ${tx(`限中文 ≤${MAX_CLUE_ZH_CHARS} 字 或 印尼语 ≤${MAX_CLUE_ID_WORDS} 词`, `Maks ${MAX_CLUE_ZH_CHARS} huruf ZH / ${MAX_CLUE_ID_WORDS} kata ID`)}</span>
                <span id="wg-clue-counter">0/${MAX_CLUE_ZH_CHARS} · 0/${MAX_CLUE_ID_WORDS}</span>
              </div>
              <form class="wg-input-row" id="wg-desc-form">
                <input type="text" id="wg-desc-input" maxlength="32" placeholder="${tx('输入 1 个极简线索（勿含原词/禁语）...', '1 petunjuk singkat (tanpa kata terlarang)...')}" autocomplete="off" />
                <button type="submit" class="btn-primary">${tx('发送', 'Kirim')}</button>
              </form>`
            : `<div class="wg-wait-banner">⏳ ${tx('等待伙伴发送极简线索中…', 'Menunggu petunjuk pasangan…')}</div>`}
          <button type="button" class="wg-buzz-btn" id="wg-buzz-btn">
            🚨 ${tx('拍灯猜异词（对+2 / 错-1）', 'Tekan Bel: Kata Beda (+2 / -1)')}
          </button>`}
    `;
  }

  private renderUndercoverVoting(): string {
    const s = this.state;
    return `
      <div class="wg-phase-bar">
        <span>🗳️ ${tx('投票揭晓环节', 'Saatnya Voting')}</span>
        <button type="button" class="chip-btn" id="wg-back-lobby">↩ ${tx('大厅', 'Lobi')}</button>
      </div>

      ${this.renderSecretCard()}
      ${this.renderDescFeed()}

      ${s.myVote
        ? `<div class="wg-wait-banner">
            ✅ ${tx('你已选择', 'Pilihanmu')}: <strong>${s.myVote === 'same' ? tx('🤝 是同一个词', '🤝 Kata Sama') : tx('🕵️ 不是同一个词', '🕵️ Kata Beda')}</strong>
            <br/>⏳ ${tx('等待伙伴投票后自动揭晓...', 'Menunggu pilihan pasangan...')}
          </div>`
        : `<div class="wg-vote-prompt">${tx('你们拿到的是同一个词吗？', 'Apakah kata kalian sama?')}</div>
           <div class="wg-vote-grid">
             <button type="button" class="btn-primary wg-vote-btn" data-wg-vote="same">🤝 ${tx('是同一个词', 'Kata Sama')}</button>
             <button type="button" class="btn-warm wg-vote-btn" data-wg-vote="diff">🕵️ ${tx('不是同一个词', 'Kata Beda')}</button>
           </div>`}
    `;
  }

  private renderDescribeGuess(mySlot: WordGameSlot, online: boolean): string {
    const s = this.state;
    const amDescriber = !online || s.describerSlot === mySlot;
    const canSendMoreClue = amDescriber && s.descriptions.length < 2;

    const guessesHtml =
      s.guesses.length > 0
        ? `<div class="wg-guess-list">
            ${s.guesses
              .map(
                (g) => `<span class="wg-guess-chip ${g.correct ? 'ok' : 'miss'}">${g.correct ? '✅' : '❌'} ${this.escape(g.text)}</span>`
              )
              .join('')}
          </div>`
        : '';

    return `
      <div class="wg-phase-bar">
        <span>💡 ${amDescriber ? tx('你是出题者', 'Kamu Pemberi Petunjuk') : tx('你是猜词者', 'Kamu Penebak')} · ${tx(`剩余 ${s.attemptsLeft} 次机会`, `Sisa ${s.attemptsLeft} tebakan`)}</span>
        <button type="button" class="chip-btn" id="wg-back-lobby">↩ ${tx('大厅', 'Lobi')}</button>
      </div>

      ${amDescriber
        ? this.renderSecretCard()
        : `<div class="wg-mystery-box">❓ ${this.getCategoryBadge(s.category)}${s.fromAi ? ' · ✨ AI' : ''}<div class="wg-mystery-sub">${tx('根据伙伴的描述猜出中文或印尼语关键词', 'Tebak kata dalam Mandarin atau Indonesia')}</div></div>`}

      ${this.renderDescFeed()}
      ${guessesHtml}

      ${s.clueWarning ? `<div class="wg-inline-warn">${this.escape(s.clueWarning)}</div>` : ''}

      ${canSendMoreClue
        ? `<div class="wg-clue-meta">
            <span>📏 ${tx(`禁语生效 · 限中文 ≤${MAX_CLUE_ZH_CHARS} 字 或 印尼语 ≤${MAX_CLUE_ID_WORDS} 词`, `Taboo aktif · maks ${MAX_CLUE_ZH_CHARS} ZH / ${MAX_CLUE_ID_WORDS} ID`)}</span>
            <span id="wg-clue-counter">0/${MAX_CLUE_ZH_CHARS} · 0/${MAX_CLUE_ID_WORDS}</span>
          </div>
          <form class="wg-input-row" id="wg-desc-form">
            <input type="text" id="wg-desc-input" maxlength="32" placeholder="${tx(`发送第 ${s.descriptions.length + 1}/2 个极简提示...`, `Petunjuk singkat ke-${s.descriptions.length + 1}/2...`)}" autocomplete="off" />
            <button type="submit" class="btn-warm">${tx('发提示', 'Petunjuk')}</button>
          </form>`
        : ''}

      ${!amDescriber || !online
        ? `<form class="wg-input-row" id="wg-guess-form">
            <input type="text" id="wg-guess-input" maxlength="32" placeholder="${tx('输入中文或印尼语答案（忽略大小写）...', 'Ketik jawaban ZH / ID...')}" autocomplete="off" />
            <button type="submit" class="btn-primary">${tx('猜词', 'Tebak')}</button>
          </form>`
        : `<div class="wg-wait-banner">⏳ ${tx('等待伙伴输入猜测答案中...', 'Menunggu tebakan pasangan...')}</div>`}
    `;
  }

  private fmtDelta(d: number): string {
    if (d > 0) return `+${d}`;
    return `${d}`;
  }

  private renderTabooInline(card: BilingualWordCard | null): string {
    if (!card) return '';
    const terms = [...(card.tabooZh ?? []), ...(card.tabooId ?? [])].filter(Boolean);
    if (terms.length === 0) return '';
    return `<div class="wg-rc-taboo">🚫 ${this.escape(terms.join(' · '))}</div>`;
  }

  private renderReveal(): string {
    const s = this.state;
    const partnerName = this.hooks.getPartnerName() || tx('伙伴', 'Pasangan');

    if (s.mode === 'undercover') {
      const same = Boolean(s.isSameOutcome);
      const myText = s.myCard ? this.formatCardText(s.myCard) : '--';
      const peerText = s.partnerCard ? this.formatCardText(s.partnerCard) : '--';
      const buzzBanner = s.buzzerSlot
        ? `<div class="wg-buzz-result">
            🚨 ${this.escape(s.buzzerName)} ${same
              ? tx('提前拍灯失误！（其实是同词）', 'salah tekan bel! (ternyata sama)')
              : tx('提前拍灯猜异词成功！独得 +2 分！', 'benar tekan bel! (+2 poin!)')}
          </div>`
        : '';

      return `
        <div class="wg-reveal-box">
          <div class="wg-reveal-badge ${same ? 'same' : 'diff'}">
            ${same ? `🤝 ${tx('真相：是同一个词！', 'Hasil: KATA SAMA!')}` : `🕵️ ${tx('真相：不是同一个词！', 'Hasil: KATA BEDA!')}`}
          </div>
          ${buzzBanner}
          <div class="wg-reveal-pair">
            <div class="wg-reveal-card">
              <div class="wg-rc-label">${tx('你的词卡', 'Kartumu')} (${this.fmtDelta(s.myDeltaLast)})</div>
              <div class="wg-rc-word">${this.escape(myText)}</div>
              ${this.renderTabooInline(s.myCard)}
              ${!s.buzzerSlot ? `<div class="wg-rc-vote">${s.myVote === 'same' ? '🤝 ' + tx('投：同词', 'Pilih: Sama') : '🕵️ ' + tx('投：异词', 'Pilih: Beda')}</div>` : ''}
            </div>
            <div class="wg-reveal-card">
              <div class="wg-rc-label">${this.escape(partnerName)} (${this.fmtDelta(s.partnerDeltaLast)})</div>
              <div class="wg-rc-word">${this.escape(peerText)}</div>
              ${this.renderTabooInline(s.partnerCard)}
              ${!s.buzzerSlot ? `<div class="wg-rc-vote">${s.partnerVote === 'same' ? '🤝 ' + tx('投：同词', 'Pilih: Sama') : '🕵️ ' + tx('投：异词', 'Pilih: Beda')}</div>` : ''}
            </div>
          </div>
          <div class="wg-score-pill">🏆 ${tx('我', 'Aku')} ${s.myScore} (${this.fmtDelta(s.myDeltaLast)}) : ${s.partnerScore} (${this.fmtDelta(s.partnerDeltaLast)}) ${this.escape(partnerName)}</div>
          <div class="wg-reveal-actions">
            <button type="button" class="btn-secondary" id="wg-back-lobby">↩ ${tx('返回大厅', 'Kembali')}</button>
            <button type="button" class="btn-primary" id="wg-next-round">🔄 ${tx('再来一局', 'Ronde Baru')}</button>
          </div>
        </div>
      `;
    }

    const ansText = s.myCard ? this.formatCardText(s.myCard) : '--';
    return `
      <div class="wg-reveal-box">
        <div class="wg-reveal-badge ${s.guessWon ? 'same' : 'diff'}">
          ${s.guessWon ? `🎉 ${tx('猜中啦！双方各 +1 分！', 'Benar! Masing-masing +1!')}` : `💡 ${tx('差一点点！看看正确答案吧', 'Hampir benar! Ini jawabannya')}`}
        </div>
        <div class="wg-reveal-card single">
          <div class="wg-rc-label">${this.getCategoryBadge(s.category)}</div>
          <div class="wg-rc-word">${this.escape(ansText)}</div>
          ${this.renderTabooInline(s.myCard)}
        </div>
        <div class="wg-score-pill">🏆 ${tx('我', 'Aku')} ${s.myScore} : ${s.partnerScore} ${this.escape(partnerName)}</div>
        <div class="wg-reveal-actions">
          <button type="button" class="btn-secondary" id="wg-back-lobby">↩ ${tx('返回大厅', 'Kembali')}</button>
          <button type="button" class="btn-primary" id="wg-next-round">🔄 ${tx('互换身份再来一局', 'Tukar Peran & Lanjut')}</button>
        </div>
      </div>
    `;
  }

  private bindEvents(): void {
    this.cardEl.querySelector('#wg-close')?.addEventListener('click', () => this.close());
    this.cardEl.querySelector('#wg-back-lobby')?.addEventListener('click', () => this.returnToLobby(true));

    this.cardEl.querySelectorAll<HTMLButtonElement>('[data-wg-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.wgMode as WordGameMode;
        this.state.mode = mode;
        this.hooks.onPlayPop(520);
        this.render();
      });
    });

    this.cardEl.querySelector('#wg-ai-gen')?.addEventListener('click', () => {
      void this.handleGenerateAiPair();
    });

    this.cardEl.querySelector('#wg-start-btn')?.addEventListener('click', () => {
      if (this.state.mode === 'undercover') this.startUndercoverRound();
      else this.startDescribeGuessRound();
    });

    this.cardEl.querySelector('#wg-next-round')?.addEventListener('click', () => {
      if (this.state.mode === 'undercover') this.startUndercoverRound();
      else this.startDescribeGuessRound();
    });

    this.cardEl.querySelector('#wg-flip-card')?.addEventListener('click', () => {
      this.state.cardRevealed = !this.state.cardRevealed;
      this.hooks.onPlayPop(this.state.cardRevealed ? 680 : 480);
      this.render();
    });

    const descInput = this.cardEl.querySelector<HTMLInputElement>('#wg-desc-input');
    const clueCounter = this.cardEl.querySelector<HTMLElement>('#wg-clue-counter');
    descInput?.addEventListener('input', () => {
      if (!clueCounter) return;
      const units = countClueUnits(descInput.value);
      const over = units.hanziCount > MAX_CLUE_ZH_CHARS || units.latinWordCount > MAX_CLUE_ID_WORDS;
      clueCounter.textContent = `${units.hanziCount}/${MAX_CLUE_ZH_CHARS} · ${units.latinWordCount}/${MAX_CLUE_ID_WORDS}`;
      clueCounter.classList.toggle('over', over);
    });

    this.cardEl.querySelector('#wg-desc-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = this.cardEl.querySelector<HTMLInputElement>('#wg-desc-input');
      if (!input) return;
      const val = input.value;
      if (this.submitDescription(val)) {
        input.value = '';
      }
    });

    this.cardEl.querySelector('#wg-buzz-btn')?.addEventListener('click', () => {
      this.submitBuzzDiff();
    });

    this.cardEl.querySelector('#wg-guess-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = this.cardEl.querySelector<HTMLInputElement>('#wg-guess-input');
      if (!input) return;
      const val = input.value;
      input.value = '';
      this.submitGuess(val);
    });

    this.cardEl.querySelectorAll<HTMLButtonElement>('[data-wg-vote]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.submitVote(btn.dataset.wgVote as UndercoverVote);
      });
    });
  }
}
