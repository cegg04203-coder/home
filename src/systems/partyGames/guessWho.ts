import { PARTY_TEXT, tx } from '../../i18n';
import { TabletopLounge } from '../../ui/tabletopLounge';
import {
  GUESS_WHO_BY_ID,
  GUESS_WHO_CHARACTERS,
  GUESS_WHO_QUICK_QUESTIONS,
  getGwCharName,
  getGwCharTraitBadges,
  inferTraitFromFreeText,
  renderGuessWhoAvatarSvg,
  type GuessWhoCharacter,
  type GwTraitKey,
} from './guessWhoData';
import type { PartyGameHooks, PartyGameMsg, PartySlot } from './types';

type GwPhase = 'lobby' | 'pick' | 'playing' | 'finished';

interface GwPendingQuestion {
  seq: number;
  asker: PartySlot;
  text: string;
  traitKey?: string;
  answer: boolean | null;
}

interface GwLogItem {
  asker: PartySlot;
  text: string;
  answer: boolean | null;
}

export class GuessWhoGame {
  private hooks: PartyGameHooks;
  private lounge: TabletopLounge;
  private panelEl: HTMLDivElement;

  private isOpen = false;
  private startedOnline = false;
  private gameId = '';
  private phase: GwPhase = 'lobby';
  private seq = 0;
  private turn: PartySlot = 'host';

  /** My secretly chosen character (never transmitted until guess/reveal) */
  private mySecretId: string | null = null;
  /** Opponent's revealed secret (only known after guess or game end) */
  private oppSecretRevealedId: string | null = null;
  /** Solo AI's secret character & remaining candidate IDs */
  private aiSecretId: string | null = null;
  private aiCandidates: string[] = [];
  private aiAskedTraits = new Set<string>();

  /** Set of character IDs I have flipped down (excluded) */
  private myFlipped = new Set<string>();
  /** Opponent's live remaining unflipped count (out of 24) */
  private remainingCount: { host: number; guest: number } = { host: 24, guest: 24 };
  private readyState: { host: boolean; guest: boolean } = { host: false, guest: false };

  private pendingQuestion: GwPendingQuestion | null = null;
  private qaLog: GwLogItem[] = [];
  private guessMode = false;
  private winner: PartySlot | null = null;
  private resultDetail = '';
  private customDraft = '';

  private aiTimer: number | null = null;

  constructor(hooks: PartyGameHooks) {
    this.hooks = hooks;
    this.lounge = new TabletopLounge({
      id: 'party-guesswho-modal',
      title: tx('🕵️ 猜猜我是谁', '🕵️ Tebak Siapa?'),
      perspective: 'flat',
      extraClass: 'tl-guesswho',
      onExit: () => this.close(this.isActiveMatch()),
      onEmote: (em) => this.hooks.onEmote?.(em),
    });

    this.panelEl = document.createElement('div');
    this.panelEl.className = 'gw-root';
    this.lounge.boardSlotEl.appendChild(this.panelEl);
    this.renderTopActions();
  }

  public get openState(): boolean {
    return this.isOpen;
  }

  public isActiveMatch(): boolean {
    return this.isOpen && (this.phase === 'pick' || this.phase === 'playing');
  }

  private clearTimers(): void {
    if (this.aiTimer !== null) {
      window.clearTimeout(this.aiTimer);
      this.aiTimer = null;
    }
  }

  private getMySlot(): PartySlot {
    return this.hooks.getRole() === 'guest' ? 'guest' : 'host';
  }

  private getOppSlot(): PartySlot {
    return this.getMySlot() === 'host' ? 'guest' : 'host';
  }

  private isOnline(): boolean {
    return this.hooks.isConnected() && this.hooks.getRole() !== 'solo';
  }

  private getSlotName(slot: PartySlot): string {
    if (slot === this.getMySlot()) return this.hooks.getLocalName();
    if (this.startedOnline || this.isOnline()) return this.hooks.getPartnerName();
    return tx('暖木侦探 AI', 'Bot Detektif');
  }

  private renderTopActions(): void {
    this.lounge.topActionsEl.innerHTML = `
      <button type="button" class="tl-glass-btn" data-gw-lobby>🎮 ${tx('返回大厅', 'Lobi')}</button>
      <button type="button" class="tl-glass-btn" data-gw-restart>🔄 ${tx('重开', 'Ulang')}</button>
    `;
    this.lounge.topActionsEl.querySelector('[data-gw-lobby]')?.addEventListener('click', () => {
      this.close(this.isActiveMatch());
      this.hooks.onBackToLobby?.();
    });
    this.lounge.topActionsEl.querySelector('[data-gw-restart]')?.addEventListener('click', () => {
      this.startNewMatch(true);
    });
  }

  public open(): void {
    this.isOpen = true;
    this.lounge.open();
    this.renderTopActions();
    this.render();
  }

  public close(notify = false): void {
    if (notify && this.startedOnline && (this.phase === 'pick' || this.phase === 'playing')) {
      this.hooks.sendPacket({
        game: 'guesswho',
        k: 'exit',
        gameId: this.gameId,
        byName: this.hooks.getLocalName(),
      });
    }
    this.clearTimers();
    this.isOpen = false;
    this.lounge.close();
  }

  public refreshConnectionState(): void {
    if (this.isOpen) this.render();
  }

  public refreshLanguage(): void {
    this.lounge.setTitle(tx('🕵️ 猜猜我是谁', '🕵️ Tebak Siapa?'));
    this.lounge.refreshLabels();
    this.renderTopActions();
    if (this.isOpen) this.render();
  }

  public resyncOnReconnect(): void {
    if (!this.startedOnline || !this.gameId || this.phase === 'lobby') {
      this.refreshConnectionState();
      return;
    }
    if (this.hooks.getRole() === 'host') {
      this.sendSyncSnapshot();
    } else {
      this.hooks.sendPacket({
        game: 'guesswho',
        k: 'sync_req',
        gameId: this.gameId,
        slot: this.getMySlot(),
      });
    }
  }

  private sendSyncSnapshot(): void {
    const mySlot = this.getMySlot();
    const revealed: Partial<Record<PartySlot, string>> = {};
    if (this.phase === 'finished') {
      if (this.mySecretId) revealed[mySlot] = this.mySecretId;
      if (this.oppSecretRevealedId) revealed[this.getOppSlot()] = this.oppSecretRevealedId;
    }
    this.hooks.sendPacket({
      game: 'guesswho',
      k: 'sync',
      gameId: this.gameId,
      seq: this.seq,
      phase: this.phase === 'lobby' ? 'pick' : this.phase,
      turn: this.turn,
      ready: { ...this.readyState },
      remaining: { ...this.remainingCount },
      pendingQuestion: this.pendingQuestion ? { ...this.pendingQuestion } : null,
      winner: this.winner,
      revealedSecrets: this.phase === 'finished' ? revealed : undefined,
    });
  }

  private startNewMatch(broadcast: boolean): void {
    this.clearTimers();
    const online = this.isOnline();
    this.startedOnline = online;
    this.gameId = `gw_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    this.phase = 'pick';
    this.seq = 0;
    this.turn = Math.random() < 0.5 ? 'host' : 'guest';
    this.mySecretId = null;
    this.oppSecretRevealedId = null;
    this.myFlipped.clear();
    this.remainingCount = { host: 24, guest: 24 };
    this.readyState = { host: false, guest: false };
    this.pendingQuestion = null;
    this.qaLog = [];
    this.guessMode = false;
    this.winner = null;
    this.resultDetail = '';
    this.customDraft = '';

    if (!online) {
      const rand = GUESS_WHO_CHARACTERS[Math.floor(Math.random() * GUESS_WHO_CHARACTERS.length)];
      this.aiSecretId = rand.id;
      this.aiCandidates = GUESS_WHO_CHARACTERS.map((c) => c.id);
      this.aiAskedTraits.clear();
      this.turn = this.getMySlot(); // Player goes first in solo mode for snappy testing
    } else {
      this.aiSecretId = null;
      this.aiCandidates = [];
      if (broadcast) {
        this.hooks.sendPacket({
          game: 'guesswho',
          k: 'start',
          gameId: this.gameId,
          firstTurn: this.turn,
          starterName: this.hooks.getLocalName(),
        });
        this.hooks.onSystemChat(
          `🕵️ ${this.hooks.getLocalName()} ${tx('发起了「猜猜我是谁」！', 'memulai Tebak Siapa!')}`
        );
      }
    }

    this.hooks.onPlayCardDeal?.();
    this.render();
  }

  private pickRandomSecret(): void {
    const pick = GUESS_WHO_CHARACTERS[Math.floor(Math.random() * GUESS_WHO_CHARACTERS.length)];
    this.mySecretId = pick.id;
    this.hooks.onPlayCardFlip?.();
    this.render();
  }

  private confirmMySecret(): void {
    if (this.phase !== 'pick') return;
    if (!this.mySecretId) {
      this.pickRandomSecret();
    }
    const mySlot = this.getMySlot();
    if (this.readyState[mySlot]) return;
    this.readyState[mySlot] = true;
    this.hooks.onPlayPop(720);

    if (this.startedOnline) {
      this.hooks.sendPacket({
        game: 'guesswho',
        k: 'ready',
        gameId: this.gameId,
        slot: mySlot,
        remaining: 24,
        senderName: this.hooks.getLocalName(),
      });
      if (this.readyState.host && this.readyState.guest) {
        this.phase = 'playing';
        this.hooks.onPlayCardDeal?.();
      }
    } else {
      this.readyState[this.getOppSlot()] = true;
      this.phase = 'playing';
      this.hooks.onPlayCardDeal?.();
    }
    this.render();
  }

  private toggleFlipCard(charId: string): void {
    if (this.phase !== 'playing') return;
    if (this.guessMode) {
      this.submitFinalGuess(charId);
      return;
    }
    if (this.myFlipped.has(charId)) {
      this.myFlipped.delete(charId);
    } else {
      this.myFlipped.add(charId);
    }
    const mySlot = this.getMySlot();
    this.remainingCount[mySlot] = GUESS_WHO_CHARACTERS.length - this.myFlipped.size;
    this.hooks.onPlayCardFlip?.();

    if (this.startedOnline) {
      this.hooks.sendPacket({
        game: 'guesswho',
        k: 'remaining',
        gameId: this.gameId,
        slot: mySlot,
        remaining: this.remainingCount[mySlot],
      });
    }
    this.render();
  }

  private askQuestion(text: string, traitKey?: GwTraitKey): void {
    const clean = text.trim().slice(0, 60);
    if (!clean || this.phase !== 'playing') return;
    const mySlot = this.getMySlot();
    if (this.turn !== mySlot || this.pendingQuestion) return;

    this.guessMode = false;
    this.customDraft = '';
    this.seq += 1;
    this.pendingQuestion = {
      seq: this.seq,
      asker: mySlot,
      text: clean,
      traitKey,
      answer: null,
    };
    this.hooks.onPlayPop(640);

    if (this.startedOnline) {
      this.hooks.sendPacket({
        game: 'guesswho',
        k: 'ask',
        gameId: this.gameId,
        seq: this.seq,
        slot: mySlot,
        text: clean,
        traitKey,
        senderName: this.hooks.getLocalName(),
      });
    } else {
      // Solo AI answers truthfully after short thinking delay
      this.render();
      this.aiTimer = window.setTimeout(() => {
        this.aiTimer = null;
        this.soloAiAnswer(traitKey, clean);
      }, 650);
      return;
    }
    this.render();
  }

  private soloAiAnswer(traitKey: GwTraitKey | undefined, rawText: string): void {
    if (this.startedOnline || this.phase !== 'playing' || !this.pendingQuestion) return;
    const secret = this.aiSecretId ? GUESS_WHO_BY_ID[this.aiSecretId] : null;
    if (!secret) return;
    const effectiveKey = traitKey ?? inferTraitFromFreeText(rawText);
    let yes = false;
    if (effectiveKey) {
      const q = GUESS_WHO_QUICK_QUESTIONS.find((item) => item.key === effectiveKey);
      yes = q ? q.test(secret) : false;
    } else {
      // Check if player typed the character's name directly
      const low = rawText.toLowerCase();
      yes = low.includes(secret.nameZh.toLowerCase()) || low.includes(secret.nameId.toLowerCase());
      if (!yes) {
        this.hooks.onToast(
          tx('提示：单机 AI 最懂上方快捷特征词哦～', 'Tip: Bot paling paham tombol ciri cepat di atas!')
        );
      }
    }
    this.pendingQuestion.answer = yes;
    this.qaLog.unshift({
      asker: this.pendingQuestion.asker,
      text: this.pendingQuestion.text,
      answer: yes,
    });
    if (this.qaLog.length > 8) this.qaLog.pop();
    this.hooks.onPlayPop(yes ? 780 : 420);
    this.lounge.triggerReaction(
      yes ? 'happy' : 'smirk',
      yes ? tx('✅ 是的！', '✅ Ya!') : tx('❌ 不是哦！', '❌ Tidak!')
    );
    this.render();
  }

  private replyToQuestion(yes: boolean): void {
    if (this.phase !== 'playing' || !this.pendingQuestion) return;
    const mySlot = this.getMySlot();
    if (this.pendingQuestion.asker === mySlot || this.pendingQuestion.answer !== null) return;

    this.seq += 1;
    this.pendingQuestion.answer = yes;
    this.qaLog.unshift({
      asker: this.pendingQuestion.asker,
      text: this.pendingQuestion.text,
      answer: yes,
    });
    if (this.qaLog.length > 8) this.qaLog.pop();
    this.hooks.onPlayPop(yes ? 760 : 440);

    if (this.startedOnline) {
      this.hooks.sendPacket({
        game: 'guesswho',
        k: 'answer',
        gameId: this.gameId,
        seq: this.seq,
        slot: mySlot,
        yes,
        senderName: this.hooks.getLocalName(),
      });
      this.render();
    } else {
      // Solo AI updates its candidate list based on player's answer and ends its turn
      const tk = this.pendingQuestion.traitKey as GwTraitKey | undefined;
      if (tk) {
        const q = GUESS_WHO_QUICK_QUESTIONS.find((item) => item.key === tk);
        if (q) {
          const filtered = this.aiCandidates.filter((id) => {
            const c = GUESS_WHO_BY_ID[id];
            return c ? q.test(c) === yes : false;
          });
          if (filtered.length > 0) {
            this.aiCandidates = filtered;
          }
          this.remainingCount[this.getOppSlot()] = this.aiCandidates.length;
        }
      }
      this.render();
      this.aiTimer = window.setTimeout(() => {
        this.aiTimer = null;
        this.pendingQuestion = null;
        this.turn = this.getMySlot();
        this.hooks.onPlayCardFlip?.();
        this.render();
      }, 750);
    }
  }

  private endMyTurn(): void {
    if (this.phase !== 'playing') return;
    const mySlot = this.getMySlot();
    if (this.turn !== mySlot) return;
    if (this.pendingQuestion && this.pendingQuestion.answer === null) return;

    const nextTurn = this.getOppSlot();
    this.seq += 1;
    this.pendingQuestion = null;
    this.guessMode = false;
    this.turn = nextTurn;
    this.hooks.onPlayCardPass?.();

    if (this.startedOnline) {
      this.hooks.sendPacket({
        game: 'guesswho',
        k: 'end_turn',
        gameId: this.gameId,
        seq: this.seq,
        nextTurn,
      });
      this.render();
    } else {
      this.render();
      this.scheduleSoloAiTurn();
    }
  }

  private scheduleSoloAiTurn(): void {
    this.clearTimers();
    this.aiTimer = window.setTimeout(() => {
      this.aiTimer = null;
      this.runSoloAiTurn();
    }, 850);
  }

  private runSoloAiTurn(): void {
    if (this.startedOnline || this.phase !== 'playing') return;
    const aiSlot = this.getOppSlot();
    if (this.turn !== aiSlot) return;

    // If AI narrowed down to 1 candidate (or 2 with 40% boldness), make a guess!
    if (this.aiCandidates.length <= 1 || (this.aiCandidates.length === 2 && Math.random() < 0.45)) {
      const guessId = this.aiCandidates[Math.floor(Math.random() * this.aiCandidates.length)];
      const correct = guessId === this.mySecretId;
      const gChar = GUESS_WHO_BY_ID[guessId];
      this.oppSecretRevealedId = this.aiSecretId;
      this.winner = correct ? aiSlot : this.getMySlot();
      this.phase = 'finished';
      this.resultDetail = correct
        ? tx(
            `对手精准猜出了你的秘密角色「${gChar ? getGwCharName(gChar) : guessId}」！`,
            `Lawan tepat menebak karakter rahasiamu "${gChar ? getGwCharName(gChar) : guessId}"!`
          )
        : tx(
            `对手猜了「${gChar ? getGwCharName(gChar) : guessId}」，猜错啦！你获胜！`,
            `Lawan menebak "${gChar ? getGwCharName(gChar) : guessId}" dan salah! Kamu menang!`
          );
      if (!correct) {
        this.hooks.onPlayCelebration();
        this.hooks.onCelebrationBurst();
      } else {
        this.hooks.onPlayLowThud();
      }
      this.render();
      return;
    }

    // Pick question with best ~50/50 information split across remaining candidates
    let bestQ = GUESS_WHO_QUICK_QUESTIONS[0];
    let bestScore = Infinity;
    for (const q of GUESS_WHO_QUICK_QUESTIONS) {
      if (this.aiAskedTraits.has(q.key)) continue;
      let yesCount = 0;
      for (const id of this.aiCandidates) {
        const c = GUESS_WHO_BY_ID[id];
        if (c && q.test(c)) yesCount++;
      }
      if (yesCount === 0 || yesCount === this.aiCandidates.length) continue;
      const diff = Math.abs(yesCount - this.aiCandidates.length / 2);
      if (diff < bestScore) {
        bestScore = diff;
        bestQ = q;
      }
    }

    this.aiAskedTraits.add(bestQ.key);
    this.seq += 1;
    this.pendingQuestion = {
      seq: this.seq,
      asker: aiSlot,
      text: bestQ.label(),
      traitKey: bestQ.key,
      answer: null,
    };
    this.hooks.onPlayPop(580);
    this.lounge.triggerReaction('thinking', `❓ ${bestQ.label()}`);
    this.render();
  }

  private submitFinalGuess(charId: string): void {
    if (this.phase !== 'playing') return;
    const mySlot = this.getMySlot();
    if (this.turn !== mySlot) return;

    const guessed = GUESS_WHO_BY_ID[charId];
    if (!guessed) return;
    this.guessMode = false;

    if (this.startedOnline) {
      this.seq += 1;
      this.hooks.sendPacket({
        game: 'guesswho',
        k: 'guess',
        gameId: this.gameId,
        seq: this.seq,
        slot: mySlot,
        guessedId: charId,
        mySecretId: this.mySecretId || GUESS_WHO_CHARACTERS[0].id,
        senderName: this.hooks.getLocalName(),
      });
      this.hooks.onToast(
        tx(`🎯 已发起最终指认：${getGwCharName(guessed)}，等待揭晓…`, `🎯 Menebak ${getGwCharName(guessed)}, menunggu hasil…`)
      );
      this.hooks.onPlayCardPlay?.(true);
      this.render();
      return;
    }

    // Solo mode resolve immediately
    const correct = charId === this.aiSecretId;
    this.oppSecretRevealedId = this.aiSecretId;
    this.winner = correct ? mySlot : this.getOppSlot();
    this.phase = 'finished';
    this.resultDetail = correct
      ? tx(
          `🎯 慧眼识人！你猜中了「${getGwCharName(guessed)}」！`,
          `🎯 Tepat sekali! Kamu berhasil menebak "${getGwCharName(guessed)}"!`
        )
      : tx(
          `😅 差一点！你猜了「${getGwCharName(guessed)}」，但 TA 不是对手的秘密角色。`,
          `😅 Hampir! "${getGwCharName(guessed)}" bukan karakter rahasia lawan.`
        );
    if (correct) {
      this.hooks.onPlayCelebration();
      this.hooks.onCelebrationBurst();
    } else {
      this.hooks.onPlayLowThud();
    }
    this.render();
  }

  public handleMessage(msg: Extract<PartyGameMsg, { game: 'guesswho' }>): void {
    switch (msg.k) {
      case 'start': {
        this.clearTimers();
        this.startedOnline = true;
        this.gameId = msg.gameId;
        this.phase = 'pick';
        this.seq = 0;
        this.turn = msg.firstTurn;
        this.mySecretId = null;
        this.oppSecretRevealedId = null;
        this.myFlipped.clear();
        this.remainingCount = { host: 24, guest: 24 };
        this.readyState = { host: false, guest: false };
        this.pendingQuestion = null;
        this.qaLog = [];
        this.guessMode = false;
        this.winner = null;
        this.resultDetail = '';
        this.open();
        this.hooks.onPlayCardDeal?.();
        this.hooks.onToast(
          `🕵️ ${msg.starterName} ${tx('邀请你玩「猜猜我是谁」！', 'mengajakmu bermain Tebak Siapa!')}`
        );
        break;
      }
      case 'ready': {
        if (msg.gameId !== this.gameId) return;
        this.readyState[msg.slot] = true;
        this.remainingCount[msg.slot] = msg.remaining;
        if (this.phase === 'pick' && this.readyState.host && this.readyState.guest) {
          this.phase = 'playing';
          this.hooks.onPlayCardDeal?.();
          this.hooks.onToast(tx('双方已选好秘密角色，推理开始！', 'Keduanya siap! Mulai menebak!'));
        }
        this.render();
        break;
      }
      case 'remaining': {
        if (msg.gameId !== this.gameId) return;
        this.remainingCount[msg.slot] = msg.remaining;
        this.render();
        break;
      }
      case 'ask': {
        if (msg.gameId !== this.gameId || msg.seq <= this.seq) return;
        this.seq = msg.seq;
        this.pendingQuestion = {
          seq: msg.seq,
          asker: msg.slot,
          text: msg.text,
          traitKey: msg.traitKey,
          answer: null,
        };
        this.hooks.onPlayPop(600);
        this.lounge.triggerReaction('thinking', `❓ ${msg.text}`);
        this.render();
        break;
      }
      case 'answer': {
        if (msg.gameId !== this.gameId || msg.seq <= this.seq) return;
        this.seq = msg.seq;
        if (this.pendingQuestion) {
          this.pendingQuestion.answer = msg.yes;
          this.qaLog.unshift({
            asker: this.pendingQuestion.asker,
            text: this.pendingQuestion.text,
            answer: msg.yes,
          });
          if (this.qaLog.length > 8) this.qaLog.pop();
        }
        this.hooks.onPlayPop(msg.yes ? 780 : 420);
        this.lounge.triggerReaction(
          msg.yes ? 'happy' : 'smirk',
          msg.yes ? tx('✅ 是 (Ya)', '✅ Ya!') : tx('❌ 否 (Tidak)', '❌ Tidak!')
        );
        this.render();
        break;
      }
      case 'end_turn': {
        if (msg.gameId !== this.gameId || msg.seq <= this.seq) return;
        this.seq = msg.seq;
        this.pendingQuestion = null;
        this.guessMode = false;
        this.turn = msg.nextTurn;
        this.hooks.onPlayCardPass?.();
        this.render();
        break;
      }
      case 'guess': {
        if (msg.gameId !== this.gameId || msg.seq <= this.seq) return;
        this.seq = msg.seq;
        const mySlot = this.getMySlot();
        const mySecret = this.mySecretId || GUESS_WHO_CHARACTERS[0].id;
        const correct = msg.guessedId === mySecret;
        this.oppSecretRevealedId = msg.mySecretId;
        this.winner = correct ? msg.slot : mySlot;
        this.phase = 'finished';
        const gChar = GUESS_WHO_BY_ID[msg.guessedId];
        this.resultDetail = correct
          ? tx(
              `${msg.senderName} 猜中了你的秘密角色「${gChar ? getGwCharName(gChar) : msg.guessedId}」！`,
              `${msg.senderName} berhasil menebak "${gChar ? getGwCharName(gChar) : msg.guessedId}"!`
            )
          : tx(
              `${msg.senderName} 猜了「${gChar ? getGwCharName(gChar) : msg.guessedId}」猜错了，你获胜！`,
              `${msg.senderName} salah menebak "${gChar ? getGwCharName(gChar) : msg.guessedId}" — Kamu menang!`
            );
        this.seq += 1;
        this.hooks.sendPacket({
          game: 'guesswho',
          k: 'guess_reveal',
          gameId: this.gameId,
          seq: this.seq,
          responderSlot: mySlot,
          responderSecretId: mySecret,
          correct,
        });
        if (this.winner === mySlot) {
          this.hooks.onPlayCelebration();
          this.hooks.onCelebrationBurst();
        } else {
          this.hooks.onPlayLowThud();
        }
        this.render();
        break;
      }
      case 'guess_reveal': {
        if (msg.gameId !== this.gameId || msg.seq <= this.seq) return;
        this.seq = msg.seq;
        const mySlot = this.getMySlot();
        this.oppSecretRevealedId = msg.responderSecretId;
        this.winner = msg.correct ? mySlot : msg.responderSlot;
        this.phase = 'finished';
        const oppChar = GUESS_WHO_BY_ID[msg.responderSecretId];
        this.resultDetail = msg.correct
          ? tx(
              `🎯 猜中啦！对手的秘密角色正是「${oppChar ? getGwCharName(oppChar) : msg.responderSecretId}」！`,
              `🎯 Benar! Karakter rahasia lawan adalah "${oppChar ? getGwCharName(oppChar) : msg.responderSecretId}"!`
            )
          : tx(
              `😅 猜错啦！对手的秘密角色其实是「${oppChar ? getGwCharName(oppChar) : msg.responderSecretId}」。`,
              `😅 Salah! Ternyata karakter lawan adalah "${oppChar ? getGwCharName(oppChar) : msg.responderSecretId}".`
            );
        if (this.winner === mySlot) {
          this.hooks.onPlayCelebration();
          this.hooks.onCelebrationBurst();
          this.hooks.onSystemChat(
            `🕵️ ${this.hooks.getLocalName()} ${tx('在「猜猜我是谁」中精准破案获胜！', 'menang di Tebak Siapa!')}`,
            true
          );
        } else {
          this.hooks.onPlayLowThud();
        }
        this.render();
        break;
      }
      case 'sync_req': {
        if (msg.gameId !== this.gameId) return;
        this.sendSyncSnapshot();
        break;
      }
      case 'sync': {
        if (msg.gameId !== this.gameId || msg.seq < this.seq) return;
        this.seq = msg.seq;
        this.phase = msg.phase;
        this.turn = msg.turn;
        this.readyState = { ...msg.ready };
        this.remainingCount = { ...msg.remaining };
        this.pendingQuestion = msg.pendingQuestion ? { ...msg.pendingQuestion } : null;
        this.winner = msg.winner;
        if (msg.revealedSecrets) {
          const opp = this.getOppSlot();
          if (msg.revealedSecrets[opp]) this.oppSecretRevealedId = msg.revealedSecrets[opp]!;
        }
        this.render();
        break;
      }
      case 'exit': {
        if (msg.gameId && msg.gameId !== this.gameId) return;
        this.hooks.onToast(`🕵️ ${msg.byName} ${tx('退出了猜猜我是谁', 'keluar dari Tebak Siapa')}`);
        if (this.phase === 'pick' || this.phase === 'playing') {
          this.phase = 'lobby';
          this.render();
        }
        break;
      }
    }
  }

  private renderStatusPill(): string {
    if (this.hooks.isReconnecting()) {
      return `<span class="pg-status-pill warn">${PARTY_TEXT.reconnectingTag()}</span>`;
    }
    if (this.startedOnline || this.isOnline()) {
      return `<span class="pg-status-pill online">${PARTY_TEXT.onlineTag(this.hooks.getPartnerName())}</span>`;
    }
    return `<span class="pg-status-pill solo">${PARTY_TEXT.soloTag()}</span>`;
  }

  private renderSecretCardHtml(char: GuessWhoCharacter | null, label: string, highlight = false): string {
    if (!char) {
      return `
        <div class="gw-secret-card empty">
          <div class="gw-secret-badge">${label}</div>
          <div class="gw-secret-placeholder">❓ ${tx('尚未选择', 'Belum dipilih')}</div>
        </div>
      `;
    }
    const traits = getGwCharTraitBadges(char)
      .map((t) => `<span class="gw-trait-chip">${t}</span>`)
      .join('');
    return `
      <div class="gw-secret-card${highlight ? ' highlight' : ''}">
        <div class="gw-secret-avatar">${renderGuessWhoAvatarSvg(char)}</div>
        <div class="gw-secret-info">
          <div class="gw-secret-badge">${label}</div>
          <div class="gw-secret-name">${this.esc(getGwCharName(char))}</div>
          <div class="gw-secret-traits">${traits}</div>
        </div>
      </div>
    `;
  }

  private render(): void {
    const mySlot = this.getMySlot();
    const oppSlot = this.getOppSlot();
    const oppName = this.getSlotName(oppSlot);
    const myChar = this.mySecretId ? GUESS_WHO_BY_ID[this.mySecretId] : null;
    const oppChar = this.oppSecretRevealedId ? GUESS_WHO_BY_ID[this.oppSecretRevealedId] : null;
    const oppLeft = this.remainingCount[oppSlot];
    const myLeft = this.remainingCount[mySlot];

    // Top center: connection pill + opponent remaining counter
    this.lounge.topCenterEl.innerHTML = `
      ${this.renderStatusPill()}
      ${
        this.phase === 'playing' || this.phase === 'finished'
          ? `<span class="gw-opp-left-pill">🧩 ${tx(`对手剩余 ${oppLeft}/24 张`, `Lawan sisa ${oppLeft}/24`)}</span>`
          : ''
      }
    `;

    // Opponent lounge avatar mood
    if (this.phase === 'finished') {
      this.lounge.setOpponent(
        oppName,
        this.winner === mySlot ? 'shock' : 'happy',
        this.winner === mySlot ? tx('👏 被你识破啦！', '👏 Ketahuan!') : tx('🕵️ 破案成功！', '🕵️ Berhasil!')
      );
    } else if (this.phase === 'pick') {
      this.lounge.setOpponent(
        oppName,
        this.readyState[oppSlot] ? 'locked' : 'thinking',
        this.readyState[oppSlot] ? tx('✅ 已选定底牌', '✅ Sudah pilih') : tx('🤔 挑选秘密角色中…', '🤔 Memilih karakter…')
      );
    } else if (this.phase === 'playing') {
      const isMyTurn = this.turn === mySlot;
      this.lounge.setOpponent(
        oppName,
        isMyTurn ? 'idle' : 'thinking',
        isMyTurn
          ? tx(`剩余 ${oppLeft}/24 · 等你提问`, `Sisa ${oppLeft}/24 · Giliranmu`)
          : tx(`剩余 ${oppLeft}/24 · 对手思考中`, `Sisa ${oppLeft}/24 · Giliran lawan`)
      );
    } else {
      this.lounge.setOpponent(oppName, 'idle', PARTY_TEXT.loungeReady());
    }

    if (this.phase === 'lobby') {
      this.lounge.bottomStatusEl.innerHTML = '';
      const preview = GUESS_WHO_CHARACTERS.slice(0, 8)
        .map(
          (c) => `
          <div class="gw-preview-chip">
            ${renderGuessWhoAvatarSvg(c)}
            <span>${this.esc(getGwCharName(c))}</span>
          </div>`
        )
        .join('');
      this.panelEl.innerHTML = `
        <div class="pg-lobby-box gw-lobby">
          <div class="gw-lobby-title">🕵️ ${tx('猜猜我是谁 · 24人像素推理', 'Tebak Siapa? · 24 Karakter Piksel')}</div>
          <p class="modal-desc">${tx(
            '双方各密选 1 位角色，轮流用特征提问「是/否」逐步翻下排除卡片，率先猜中对方底牌即获胜！',
            'Pilih 1 karakter rahasia, bergantian tanya Ya/Tidak untuk membalik kartu, dan tebak karakter lawan duluan!'
          )}</p>
          <div class="gw-preview-strip">${preview}</div>
          <button type="button" class="tl-glass-btn primary full-w" id="gw-start-btn">${PARTY_TEXT.startMatch()}</button>
        </div>
      `;
      this.panelEl.querySelector('#gw-start-btn')?.addEventListener('click', () => this.startNewMatch(true));
      return;
    }

    if (this.phase === 'pick') {
      const iReady = this.readyState[mySlot];
      this.lounge.bottomStatusEl.innerHTML = `<span>${
        iReady
          ? tx('⏳ 已锁定秘密角色，等待对手选好…', '⏳ Terkunci! Menunggu lawan…')
          : tx('👇 点选下方任意 1 位作为你的秘密角色', '👇 Pilih 1 karakter rahasiamu')
      }</span>`;

      const gridHtml = GUESS_WHO_CHARACTERS.map((c) => {
        const picked = this.mySecretId === c.id;
        return `
          <button type="button" class="gw-card${picked ? ' picked' : ''}" data-gw-pick="${c.id}" ${iReady ? 'disabled' : ''}>
            <div class="gw-card-art">${renderGuessWhoAvatarSvg(c)}</div>
            <div class="gw-card-name">${this.esc(getGwCharName(c))}</div>
          </button>
        `;
      }).join('');

      this.panelEl.innerHTML = `
        <div class="gw-pick-bar">
          ${this.renderSecretCardHtml(myChar, tx('我的秘密角色', 'Karakter Rahasiaku'), Boolean(myChar))}
          <div class="gw-pick-btns">
            <button type="button" class="tl-glass-btn" id="gw-rand-btn" ${iReady ? 'disabled' : ''}>🎲 ${tx('随机抽取', 'Acak')}</button>
            <button type="button" class="tl-glass-btn primary" id="gw-confirm-btn" ${iReady || !myChar ? 'disabled' : ''}>
              ${iReady ? tx('✅ 已确认', '✅ Siap') : tx('✅ 确认开局', '✅ Konfirmasi')}
            </button>
          </div>
        </div>
        <div class="gw-board-grid">${gridHtml}</div>
      `;

      this.panelEl.querySelectorAll<HTMLButtonElement>('[data-gw-pick]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (iReady) return;
          this.mySecretId = btn.dataset.gwPick!;
          this.hooks.onPlayCardFlip?.();
          this.render();
        });
      });
      this.panelEl.querySelector('#gw-rand-btn')?.addEventListener('click', () => this.pickRandomSecret());
      this.panelEl.querySelector('#gw-confirm-btn')?.addEventListener('click', () => this.confirmMySecret());
      return;
    }

    if (this.phase === 'finished') {
      this.lounge.bottomStatusEl.innerHTML = '';
      const won = this.winner === mySlot;
      this.panelEl.innerHTML = `
        <div class="pg-result-banner gw-result-card">
          <div class="pg-result-title">${won ? PARTY_TEXT.youWin() : PARTY_TEXT.partnerWin(oppName)}</div>
          <p class="gw-result-sub">${this.esc(this.resultDetail)}</p>
          <div class="gw-reveal-pair">
            ${this.renderSecretCardHtml(myChar, tx('我的底牌', 'Kartuku'), !won)}
            ${this.renderSecretCardHtml(oppChar, tx(`${oppName} 的底牌`, `Kartu ${oppName}`), won)}
          </div>
          <div class="pg-result-actions">
            <button type="button" class="tl-glass-btn primary" id="gw-rematch">${PARTY_TEXT.playAgain()}</button>
            <button type="button" class="tl-glass-btn" id="gw-back-hub">🎮 ${tx('返回大厅', 'Lobi')}</button>
          </div>
        </div>
      `;
      this.panelEl.querySelector('#gw-rematch')?.addEventListener('click', () => this.startNewMatch(true));
      this.panelEl.querySelector('#gw-back-hub')?.addEventListener('click', () => {
        this.close(false);
        this.hooks.onBackToLobby?.();
      });
      return;
    }

    // === PLAYING PHASE ===
    const isMyTurn = this.turn === mySlot;
    const pq = this.pendingQuestion;

    // Action banner above 4x6 grid
    let actionPanelHtml = '';
    if (pq && pq.asker !== mySlot && pq.answer === null) {
      // Opponent asked me -> show Yes / No buttons + helpful private trait check
      let selfHint = '';
      if (pq.traitKey && myChar) {
        const qDef = GUESS_WHO_QUICK_QUESTIONS.find((q) => q.key === pq.traitKey);
        if (qDef) {
          const truth = qDef.test(myChar);
          selfHint = `<span class="gw-truth-hint">${tx('按你的底牌应答：', 'Sesuai kartumu: ')}<b>${
            truth ? tx('是 (Ya)', 'Ya') : tx('否 (Tidak)', 'Tidak')
          }</b></span>`;
        }
      }
      actionPanelHtml = `
        <div class="gw-action-box answer-mode">
          <div class="gw-q-banner">
            <span class="gw-q-who">${this.esc(oppName)} ${tx('提问：', 'bertanya:')}</span>
            <span class="gw-q-text">「${this.esc(pq.text)}」</span>
            ${selfHint}
          </div>
          <div class="gw-yn-row">
            <button type="button" class="gw-yn-btn yes" id="gw-ans-yes">✅ ${tx('是 (Ya)', 'Ya')}</button>
            <button type="button" class="gw-yn-btn no" id="gw-ans-no">❌ ${tx('否 (Tidak)', 'Tidak')}</button>
          </div>
        </div>
      `;
    } else if (pq && pq.asker === mySlot && pq.answer === null) {
      actionPanelHtml = `
        <div class="gw-action-box wait-mode">
          <div class="gw-q-banner">
            <span>⏳ ${tx('已提问：', 'Tanya:')} <b>「${this.esc(pq.text)}」</b> — ${tx('等待对方回答 是/否…', 'Menunggu jawaban Ya/Tidak…')}</span>
          </div>
        </div>
      `;
    } else if (pq && pq.asker === mySlot && pq.answer !== null) {
      actionPanelHtml = `
        <div class="gw-action-box answered-mode">
          <div class="gw-q-banner">
            <span>「${this.esc(pq.text)}」 → </span>
            <span class="gw-ans-badge ${pq.answer ? 'yes' : 'no'}">${
              pq.answer ? tx('✅ 是 (Ya)', '✅ Ya') : tx('❌ 否 (Tidak)', '❌ Tidak')
            }</span>
            <span class="gw-flip-tip">${tx('点击下方卡片翻下排除，完成后结束回合', 'Ketuk kartu untuk membalik, lalu akhiri giliran')}</span>
          </div>
          <div class="gw-turn-btns">
            <button type="button" class="tl-glass-btn primary" id="gw-end-turn">➡️ ${tx('结束本回合', 'Selesai Giliran')}</button>
            <button type="button" class="tl-glass-btn gw-guess-toggle${this.guessMode ? ' active' : ''}" id="gw-guess-btn">
              🎯 ${this.guessMode ? tx('取消猜人', 'Batal Tebak') : tx('直接猜 TA 是谁！', 'Tebak Orangnya!')}
            </button>
          </div>
        </div>
      `;
    } else if (isMyTurn) {
      const quickBtns = GUESS_WHO_QUICK_QUESTIONS.map(
        (q) =>
          `<button type="button" class="gw-quick-btn" data-gw-quick="${q.key}">${q.icon} ${this.esc(q.label())}</button>`
      ).join('');
      actionPanelHtml = `
        <div class="gw-action-box ask-mode">
          ${
            this.guessMode
              ? `<div class="gw-guess-banner">🎯 ${tx(
                  '猜人模式已开启！请点击下方某张未翻下的角色卡进行最终指认（猜错即判负）',
                  'Mode Tebak AKTIF! Ketuk 1 kartu yang terbuka untuk menebak (salah = kalah)'
                )} <button type="button" class="tl-glass-btn" id="gw-guess-btn">${tx('取消', 'Batal')}</button></div>`
              : `
                <div class="gw-quick-row">${quickBtns}</div>
                <div class="gw-ask-bottom">
                  <input type="text" class="gw-free-input" id="gw-free-input" maxlength="50" value="${this.esc(this.customDraft)}" placeholder="${tx(
                    '或输入自定义问题（如：穿蓝衣服吗？）',
                    'Atau ketik pertanyaan bebas…'
                  )}" />
                  <button type="button" class="tl-glass-btn primary" id="gw-send-free">${tx('提问', 'Tanya')}</button>
                  <button type="button" class="tl-glass-btn gw-guess-toggle" id="gw-guess-btn">🎯 ${tx('猜 TA 是谁！', 'Tebak!')}</button>
                </div>
              `
          }
        </div>
      `;
    } else {
      actionPanelHtml = `
        <div class="gw-action-box wait-mode">
          <div class="gw-q-banner">
            <span>⏳ ${tx(`轮到 ${oppName} 提问或翻牌推理中…（你仍可随时整理自己的卡片）`, `Giliran ${oppName}… (Kamu tetap bisa membalik kartumu)`)}</span>
          </div>
        </div>
      `;
    }

    // 4×6 24-card grid
    const gridHtml = GUESS_WHO_CHARACTERS.map((c) => {
      const flipped = this.myFlipped.has(c.id);
      const canClick = this.guessMode ? !flipped : true;
      return `
        <button type="button" class="gw-card${flipped ? ' flipped' : ''}${this.guessMode && !flipped ? ' guess-target' : ''}" data-gw-card="${c.id}" ${!canClick ? 'disabled' : ''}>
          <div class="gw-card-art">${renderGuessWhoAvatarSvg(c)}</div>
          <div class="gw-card-name">${this.esc(getGwCharName(c))}</div>
          ${flipped ? `<span class="gw-flip-stamp">✕</span>` : ''}
        </button>
      `;
    }).join('');

    const recentLogHtml =
      this.qaLog.length > 0
        ? `<div class="gw-log-strip">${this.qaLog
            .slice(0, 2)
            .map(
              (item) =>
                `<span class="gw-log-pill">${item.asker === mySlot ? tx('我', 'Aku') : this.esc(oppName)}: ${this.esc(item.text)} <b>${
                  item.answer ? tx('是', 'Ya') : tx('否', 'Tidak')
                }</b></span>`
            )
            .join('')}</div>`
        : '';

    this.lounge.bottomStatusEl.innerHTML = `<span>${tx(
      `我方剩余 ${myLeft}/24 · 对手剩余 ${oppLeft}/24`,
      `Kartuku ${myLeft}/24 · Lawan ${oppLeft}/24`
    )}</span>`;

    this.panelEl.innerHTML = `
      ${actionPanelHtml}
      <div class="gw-board-grid">${gridHtml}</div>
      <div class="gw-footer-dock">
        ${this.renderSecretCardHtml(myChar, tx('我的秘密角色', 'Karakter Rahasiaku'), true)}
        ${recentLogHtml}
      </div>
    `;

    // Bind events
    this.panelEl.querySelectorAll<HTMLButtonElement>('[data-gw-card]').forEach((btn) => {
      btn.addEventListener('click', () => this.toggleFlipCard(btn.dataset.gwCard!));
    });
    this.panelEl.querySelectorAll<HTMLButtonElement>('[data-gw-quick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.gwQuick as GwTraitKey;
        const q = GUESS_WHO_QUICK_QUESTIONS.find((item) => item.key === key);
        if (q) this.askQuestion(q.label(), q.key);
      });
    });
    const freeInput = this.panelEl.querySelector<HTMLInputElement>('#gw-free-input');
    if (freeInput) {
      freeInput.addEventListener('input', () => {
        this.customDraft = freeInput.value;
      });
      freeInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          this.askQuestion(freeInput.value);
        }
      });
    }
    this.panelEl.querySelector('#gw-send-free')?.addEventListener('click', () => {
      this.askQuestion(freeInput?.value || this.customDraft);
    });
    this.panelEl.querySelector('#gw-guess-btn')?.addEventListener('click', () => {
      this.guessMode = !this.guessMode;
      this.hooks.onPlayPop(this.guessMode ? 760 : 480);
      this.render();
    });
    this.panelEl.querySelector('#gw-end-turn')?.addEventListener('click', () => this.endMyTurn());
    this.panelEl.querySelector('#gw-ans-yes')?.addEventListener('click', () => this.replyToQuestion(true));
    this.panelEl.querySelector('#gw-ans-no')?.addEventListener('click', () => this.replyToQuestion(false));
  }

  private esc(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
}
