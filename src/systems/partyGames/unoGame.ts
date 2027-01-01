import { PARTY_TEXT, tx } from '../../i18n';
import { TabletopLounge } from '../../ui/tabletopLounge';
import type {
  PartyGameHooks,
  PartyGameMsg,
  PartySlot,
  UnoCard,
  UnoCardValue,
  UnoColor,
  UnoSyncState,
} from './types';

const UNO_COLORS: UnoColor[] = ['red', 'yellow', 'blue', 'green'];
const COLOR_ORDER: Record<string, number> = {
  red: 0,
  yellow: 1,
  blue: 2,
  green: 3,
  wild: 4,
};
const VAL_ORDER: Record<UnoCardValue, number> = {
  '0': 0,
  '1': 1,
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  skip: 10,
  reverse: 11,
  draw2: 12,
  wild: 13,
  wild4: 14,
};

function shuffleCards<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Generates the authentic 108-card UNO deck:
 * - 4 colors × (1×0 + 2×[1..9] + 2×skip + 2×reverse + 2×draw2) = 100
 * - 4×wild + 4×wild4 = 8
 */
function createUnoDeck(): UnoCard[] {
  const deck: UnoCard[] = [];
  let uid = 0;
  for (const color of UNO_COLORS) {
    deck.push({ id: `u_${uid++}`, color, value: '0' });
    const doubles: UnoCardValue[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'reverse', 'draw2'];
    for (const v of doubles) {
      deck.push({ id: `u_${uid++}`, color, value: v });
      deck.push({ id: `u_${uid++}`, color, value: v });
    }
  }
  for (let i = 0; i < 4; i++) {
    deck.push({ id: `u_${uid++}`, color: 'wild', value: 'wild' });
    deck.push({ id: `u_${uid++}`, color: 'wild', value: 'wild4' });
  }
  return shuffleCards(deck);
}

function isCardPlayable(card: UnoCard, topCard: UnoCard | null, activeColor: UnoColor): boolean {
  if (card.color === 'wild') return true;
  if (card.color === activeColor) return true;
  if (topCard && card.value === topCard.value) return true;
  return false;
}

function colorName(c: UnoColor): string {
  switch (c) {
    case 'red':
      return tx('红色', 'Merah');
    case 'yellow':
      return tx('黄色', 'Kuning');
    case 'blue':
      return tx('蓝色', 'Biru');
    case 'green':
      return tx('绿色', 'Hijau');
  }
}

function cardGlyph(v: UnoCardValue): string {
  switch (v) {
    case 'skip':
      return '⊘';
    case 'reverse':
      return '⇄';
    case 'draw2':
      return '+2';
    case 'wild':
      return '✦';
    case 'wild4':
      return '+4';
    default:
      return v;
  }
}

function cardSubLabel(v: UnoCardValue): string {
  switch (v) {
    case 'skip':
      return tx('跳过', 'Skip');
    case 'reverse':
      return tx('反转', 'Balik');
    case 'draw2':
      return tx('罚摸2', '+2');
    case 'wild':
      return tx('变色', 'Wild');
    case 'wild4':
      return tx('变色+4', 'Wild+4');
    default:
      return '';
  }
}

function sortUnoHand(hand: UnoCard[]): UnoCard[] {
  return [...hand].sort((a, b) => {
    const cd = COLOR_ORDER[a.color] - COLOR_ORDER[b.color];
    if (cd !== 0) return cd;
    return VAL_ORDER[a.value] - VAL_ORDER[b.value];
  });
}

export class UnoGame {
  private hooks: PartyGameHooks;
  private lounge: TabletopLounge;
  private panelEl: HTMLDivElement;

  private isOpen = false;
  private startedOnline = false;
  private dealerSlot: PartySlot = 'host';
  private drawPile: UnoCard[] = [];
  private discardPile: UnoCard[] = [];

  private state: UnoSyncState = {
    gameId: '',
    seq: 0,
    phase: 'lobby',
    turn: 'host',
    activeColor: 'red',
    topCard: null,
    deckCount: 108,
    hands: { host: [], guest: [] },
    drawnPlayableId: null,
    unoSafe: { host: false, guest: false },
    unoVulnerable: null,
    lastEvent: '',
    winner: null,
  };

  /** Card ID awaiting Wild 4-color modal selection */
  private pendingWildCardId: string | null = null;
  private aiTimer: number | null = null;
  private aiCatchTimer: number | null = null;

  constructor(hooks: PartyGameHooks) {
    this.hooks = hooks;
    this.lounge = new TabletopLounge({
      id: 'party-uno-modal',
      title: tx('🌈 UNO 经典卡牌', '🌈 UNO Klasik'),
      perspective: 'flat',
      extraClass: 'tl-uno',
      onExit: () => this.close(this.isActiveMatch()),
      onEmote: (em) => this.hooks.onEmote?.(em),
    });

    this.panelEl = document.createElement('div');
    this.panelEl.className = 'uno-root';
    this.lounge.boardSlotEl.appendChild(this.panelEl);
    this.renderTopActions();
  }

  public get openState(): boolean {
    return this.isOpen;
  }

  public isActiveMatch(): boolean {
    return this.isOpen && this.state.phase === 'playing';
  }

  private clearTimers(): void {
    if (this.aiTimer !== null) {
      window.clearTimeout(this.aiTimer);
      this.aiTimer = null;
    }
    if (this.aiCatchTimer !== null) {
      window.clearTimeout(this.aiCatchTimer);
      this.aiCatchTimer = null;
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

  private isAuthoritative(): boolean {
    return !this.startedOnline || this.getMySlot() === this.dealerSlot;
  }

  private getSlotName(slot: PartySlot): string {
    if (slot === this.getMySlot()) return this.hooks.getLocalName();
    if (this.startedOnline || this.isOnline()) return this.hooks.getPartnerName();
    return tx('UNO 小助手', 'Bot UNO');
  }

  private renderTopActions(): void {
    this.lounge.topActionsEl.innerHTML = `
      <button type="button" class="tl-glass-btn" data-uno-lobby>🎮 ${tx('返回大厅', 'Lobi')}</button>
      <button type="button" class="tl-glass-btn" data-uno-restart>🔄 ${tx('重开', 'Ulang')}</button>
    `;
    this.lounge.topActionsEl.querySelector('[data-uno-lobby]')?.addEventListener('click', () => {
      this.close(this.isActiveMatch());
      this.hooks.onBackToLobby?.();
    });
    this.lounge.topActionsEl.querySelector('[data-uno-restart]')?.addEventListener('click', () => {
      this.startNewMatch();
    });
  }

  public open(): void {
    this.isOpen = true;
    this.lounge.open();
    this.renderTopActions();
    this.render();
  }

  public close(notify = false): void {
    if (notify && this.startedOnline && this.state.phase === 'playing') {
      this.hooks.sendPacket({
        game: 'uno',
        k: 'exit',
        gameId: this.state.gameId,
        byName: this.hooks.getLocalName(),
      });
    }
    this.clearTimers();
    this.pendingWildCardId = null;
    this.isOpen = false;
    this.lounge.close();
  }

  public refreshConnectionState(): void {
    if (this.isOpen) this.render();
  }

  public refreshLanguage(): void {
    this.lounge.setTitle(tx('🌈 UNO 经典卡牌', '🌈 UNO Klasik'));
    this.lounge.refreshLabels();
    this.renderTopActions();
    if (this.isOpen) this.render();
  }

  public resyncOnReconnect(): void {
    if (!this.startedOnline || !this.state.gameId || this.state.phase === 'lobby') {
      this.refreshConnectionState();
      return;
    }
    if (this.isAuthoritative()) {
      this.hooks.sendPacket({
        game: 'uno',
        k: 'state',
        state: this.cloneState(),
      });
    } else {
      this.hooks.sendPacket({
        game: 'uno',
        k: 'sync_req',
        gameId: this.state.gameId,
        slot: this.getMySlot(),
      });
    }
  }

  private cloneState(): UnoSyncState {
    return {
      ...this.state,
      topCard: this.state.topCard ? { ...this.state.topCard } : null,
      hands: {
        host: this.state.hands.host.map((c) => ({ ...c })),
        guest: this.state.hands.guest.map((c) => ({ ...c })),
      },
      unoSafe: { ...this.state.unoSafe },
    };
  }

  private drawOneFromPile(): UnoCard | null {
    if (this.drawPile.length === 0) {
      if (this.discardPile.length <= 1) return null;
      const top = this.discardPile.pop()!;
      this.drawPile = shuffleCards(this.discardPile);
      this.discardPile = [top];
    }
    return this.drawPile.pop() ?? null;
  }

  private drawMany(slot: PartySlot, count: number): UnoCard[] {
    const drawn: UnoCard[] = [];
    for (let i = 0; i < count; i++) {
      const c = this.drawOneFromPile();
      if (!c) break;
      this.state.hands[slot].push(c);
      drawn.push(c);
    }
    if (this.state.hands[slot].length >= 2) {
      this.state.unoSafe[slot] = false;
      if (this.state.unoVulnerable === slot) {
        this.state.unoVulnerable = null;
      }
    }
    this.state.deckCount = this.drawPile.length;
    return drawn;
  }

  private startNewMatch(): void {
    this.clearTimers();
    this.pendingWildCardId = null;
    const online = this.isOnline();
    this.startedOnline = online;
    const mySlot = this.getMySlot();
    this.dealerSlot = mySlot;

    this.drawPile = createUnoDeck();
    const hostHand = this.drawPile.splice(0, 7);
    const guestHand = this.drawPile.splice(0, 7);

    // Pick a colored numbered card as starting top card (avoid starting on Wild / +4 / Skip)
    let startIdx = this.drawPile.findIndex(
      (c) => c.color !== 'wild' && c.value !== 'skip' && c.value !== 'reverse' && c.value !== 'draw2'
    );
    if (startIdx < 0) {
      startIdx = this.drawPile.findIndex((c) => c.color !== 'wild');
    }
    const startCard = this.drawPile.splice(Math.max(0, startIdx), 1)[0];
    this.discardPile = [startCard];
    const startColor: UnoColor = startCard.color === 'wild' ? 'red' : startCard.color;

    this.state = {
      gameId: `uno_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      seq: 1,
      phase: 'playing',
      turn: mySlot,
      activeColor: startColor,
      topCard: startCard,
      deckCount: this.drawPile.length,
      hands: { host: hostHand, guest: guestHand },
      drawnPlayableId: null,
      unoSafe: { host: false, guest: false },
      unoVulnerable: null,
      lastEvent: tx(
        `开局发牌每人 7 张！起始色：${colorName(startColor)}`,
        `7 kartu dibagikan! Warna awal: ${colorName(startColor)}`
      ),
      winner: null,
    };

    this.hooks.onPlayCardDeal?.();
    if (online) {
      this.hooks.sendPacket({
        game: 'uno',
        k: 'start',
        state: this.cloneState(),
        starterName: this.hooks.getLocalName(),
      });
      this.hooks.onSystemChat(
        `🌈 ${this.hooks.getLocalName()} ${tx('发起了「UNO」经典卡牌对局！', 'memulai permainan UNO!')}`
      );
    }
    this.render();
  }

  private handleCardClick(cardId: string): void {
    const mySlot = this.getMySlot();
    if (this.state.phase !== 'playing' || this.state.turn !== mySlot) return;

    // If a drawn card is pending immediate decision, only allow playing that drawn card or passing
    if (this.state.drawnPlayableId && cardId !== this.state.drawnPlayableId) {
      this.hooks.onPlayLowThud();
      this.hooks.onToast(tx('刚摸到可出牌！可选择「直接打出」或「跳过」', 'Mainkan kartu yang baru diambil atau klik Lewat!'));
      return;
    }

    const card = this.state.hands[mySlot].find((c) => c.id === cardId);
    if (!card) return;
    if (!isCardPlayable(card, this.state.topCard, this.state.activeColor)) {
      this.hooks.onPlayLowThud();
      return;
    }

    if (card.color === 'wild') {
      this.pendingWildCardId = card.id;
      this.hooks.onPlayPop(640);
      this.render();
      return;
    }

    this.dispatchAction({ act: 'play', cardId: card.id });
  }

  private confirmWildColor(color: UnoColor): void {
    if (!this.pendingWildCardId) return;
    const cardId = this.pendingWildCardId;
    this.pendingWildCardId = null;
    this.dispatchAction({ act: 'play', cardId, chosenColor: color });
  }

  private dispatchAction(payload: {
    act: 'play' | 'draw' | 'pass_drawn' | 'call_uno' | 'catch_uno';
    cardId?: string;
    chosenColor?: UnoColor;
  }): void {
    const mySlot = this.getMySlot();
    if (this.isAuthoritative()) {
      this.applyActionAuthoritative(mySlot, payload);
    } else {
      this.hooks.sendPacket({
        game: 'uno',
        k: 'action',
        gameId: this.state.gameId,
        expectSeq: this.state.seq,
        slot: mySlot,
        act: payload.act,
        cardId: payload.cardId,
        chosenColor: payload.chosenColor,
        senderName: this.hooks.getLocalName(),
      });
    }
  }

  private applyActionAuthoritative(
    slot: PartySlot,
    payload: {
      act: 'play' | 'draw' | 'pass_drawn' | 'call_uno' | 'catch_uno';
      cardId?: string;
      chosenColor?: UnoColor;
    }
  ): void {
    if (this.state.phase !== 'playing') return;
    const other: PartySlot = slot === 'host' ? 'guest' : 'host';

    if (payload.act === 'call_uno') {
      const handLen = this.state.hands[slot].length;
      if (handLen > 2) return;
      this.state.unoSafe[slot] = true;
      if (this.state.unoVulnerable === slot) {
        this.state.unoVulnerable = null;
      }
      this.state.lastEvent = tx(
        `📣 ${this.getSlotName(slot)} 大喊：UNO！`,
        `📣 ${this.getSlotName(slot)} berteriak: UNO!`
      );
      this.state.seq += 1;
      this.broadcastAndRender('uno');
      return;
    }

    if (payload.act === 'catch_uno') {
      if (this.state.unoVulnerable !== other) return;
      this.drawMany(other, 2);
      this.state.unoVulnerable = null;
      this.state.unoSafe[other] = false;
      this.state.lastEvent = tx(
        `🚨 ${this.getSlotName(slot)} 抓到 ${this.getSlotName(other)} 没喊 UNO！罚摸 2 张！`,
        `🚨 ${this.getSlotName(slot)} menangkap ${this.getSlotName(other)} lupa teriak UNO! +2 kartu!`
      );
      this.state.seq += 1;
      this.broadcastAndRender('catch');
      return;
    }

    // Turn-gated actions
    if (this.state.turn !== slot) return;

    if (payload.act === 'pass_drawn') {
      if (!this.state.drawnPlayableId) return;
      this.state.drawnPlayableId = null;
      this.state.turn = other;
      this.state.lastEvent = tx(
        `${this.getSlotName(slot)} 选择保留摸到的牌并跳过回合`,
        `${this.getSlotName(slot)} menyimpan kartu dan melewati giliran`
      );
      this.state.seq += 1;
      this.broadcastAndRender('pass');
      return;
    }

    if (payload.act === 'draw') {
      if (this.state.drawnPlayableId) return;
      // Clear any un-caught vulnerability from opponent once player moves on
      if (this.state.unoVulnerable === other) this.state.unoVulnerable = null;

      const drawn = this.drawMany(slot, 1);
      if (drawn.length === 0) {
        this.state.turn = other;
        this.state.lastEvent = tx('牌堆已空，跳过回合', 'Dek kosong, giliran dilewati');
        this.state.seq += 1;
        this.broadcastAndRender('pass');
        return;
      }

      const card = drawn[0];
      if (isCardPlayable(card, this.state.topCard, this.state.activeColor)) {
        this.state.drawnPlayableId = card.id;
        this.state.lastEvent = tx(
          `${this.getSlotName(slot)} 摸了 1 张牌（可立即打出！）`,
          `${this.getSlotName(slot)} mengambil 1 kartu (bisa dimainkan!)`
        );
      } else {
        this.state.drawnPlayableId = null;
        this.state.turn = other;
        this.state.lastEvent = tx(
          `${this.getSlotName(slot)} 摸了 1 张牌，暂无可出牌`,
          `${this.getSlotName(slot)} mengambil 1 kartu`
        );
      }
      this.state.seq += 1;
      this.broadcastAndRender('deal');
      return;
    }

    if (payload.act === 'play' && payload.cardId) {
      if (this.state.drawnPlayableId && payload.cardId !== this.state.drawnPlayableId) return;
      const idx = this.state.hands[slot].findIndex((c) => c.id === payload.cardId);
      if (idx < 0) return;
      const card = this.state.hands[slot][idx];
      if (!isCardPlayable(card, this.state.topCard, this.state.activeColor)) return;

      // Playing a card closes opponent's previous catch window
      if (this.state.unoVulnerable === other) {
        this.state.unoVulnerable = null;
      }

      this.state.hands[slot].splice(idx, 1);
      this.discardPile.push(card);
      this.state.topCard = card;
      this.state.drawnPlayableId = null;

      const nextColor: UnoColor =
        card.color === 'wild' ? (payload.chosenColor ?? 'red') : card.color;
      this.state.activeColor = nextColor;

      // Check win immediately!
      if (this.state.hands[slot].length === 0) {
        this.state.phase = 'finished';
        this.state.winner = slot;
        this.state.unoVulnerable = null;
        this.state.lastEvent = tx(
          `🏆 ${this.getSlotName(slot)} 清空所有手牌，赢得 UNO 胜利！`,
          `🏆 ${this.getSlotName(slot)} menghabiskan semua kartu & MENANG UNO!`
        );
        this.state.seq += 1;
        this.broadcastAndRender('win');
        return;
      }

      // Check UNO vulnerability when dropping to 1 card
      let unoSuffix = '';
      if (this.state.hands[slot].length === 1) {
        if (this.state.unoSafe[slot]) {
          this.state.unoVulnerable = null;
          unoSuffix = tx('（已喊 UNO!）', ' (Sudah UNO!)');
        } else {
          this.state.unoVulnerable = slot;
        }
      } else {
        this.state.unoSafe[slot] = false;
      }

      // Apply card effect (2-player rules: skip & reverse both grant another turn!)
      let sfx: 'play' | 'strong' | 'wild' = card.color === 'wild' ? 'wild' : 'play';
      const name = this.getSlotName(slot);

      if (card.value === 'skip' || card.value === 'reverse') {
        this.state.turn = slot;
        sfx = 'strong';
        this.state.lastEvent = tx(
          `${name} 打出${card.value === 'skip' ? '跳过' : '反转'}！双人局连出回合${unoSuffix}`,
          `${name} main ${card.value === 'skip' ? 'Skip' : 'Reverse'}! Main lagi${unoSuffix}`
        );
      } else if (card.value === 'draw2') {
        this.drawMany(other, 2);
        this.state.turn = slot;
        sfx = 'strong';
        this.state.lastEvent = tx(
          `${name} 打出 +2！${this.getSlotName(other)} 摸 2 张并跳过回合${unoSuffix}`,
          `${name} main +2! ${this.getSlotName(other)} ambil 2 kartu & dilewati${unoSuffix}`
        );
      } else if (card.value === 'wild4') {
        this.drawMany(other, 4);
        this.state.turn = slot;
        sfx = 'wild';
        this.state.lastEvent = tx(
          `${name} 打出变色 +4 → ${colorName(nextColor)}！${this.getSlotName(other)} 摸 4 张${unoSuffix}`,
          `${name} main Wild +4 → ${colorName(nextColor)}! ${this.getSlotName(other)} +4 kartu${unoSuffix}`
        );
      } else if (card.value === 'wild') {
        this.state.turn = other;
        sfx = 'wild';
        this.state.lastEvent = tx(
          `${name} 变色为「${colorName(nextColor)}」${unoSuffix}`,
          `${name} ubah warna ke ${colorName(nextColor)}${unoSuffix}`
        );
      } else {
        this.state.turn = other;
        this.state.lastEvent = tx(
          `${name} 打出 ${colorName(nextColor)} ${card.value}${unoSuffix}`,
          `${name} main ${colorName(nextColor)} ${card.value}${unoSuffix}`
        );
      }

      this.state.deckCount = this.drawPile.length;
      this.state.seq += 1;
      this.broadcastAndRender(sfx);
    }
  }

  private playSfx(sfx?: 'play' | 'strong' | 'deal' | 'wild' | 'uno' | 'catch' | 'pass' | 'win'): void {
    switch (sfx) {
      case 'play':
        this.hooks.onPlayCardPlay?.(false);
        break;
      case 'strong':
        this.hooks.onPlayCardPlay?.(true);
        this.lounge.shakeTable(240);
        break;
      case 'deal':
        this.hooks.onPlayCardDeal?.();
        break;
      case 'wild':
        this.hooks.onPlayWildColor?.();
        this.lounge.flashSpotlight('cyan', 480);
        break;
      case 'uno':
        this.hooks.onPlayUnoShout?.();
        this.lounge.flashSpotlight('gold', 560);
        this.lounge.spawnBurst('gold', 12);
        break;
      case 'catch':
        this.hooks.onPlayCardPlay?.(true);
        this.lounge.flashSpotlight('red', 520);
        this.lounge.shakeTable(320);
        break;
      case 'pass':
        this.hooks.onPlayCardPass?.();
        break;
      case 'win':
        if (this.state.winner === this.getMySlot()) {
          this.hooks.onPlayCelebration();
          this.hooks.onCelebrationBurst();
          this.hooks.onSystemChat(
            `🌈 ${this.hooks.getLocalName()} ${tx('率先清空手牌，赢得「UNO」胜利！', 'menang permainan UNO!')}`,
            true
          );
        } else {
          this.hooks.onPlayLowThud();
        }
        break;
    }
  }

  private broadcastAndRender(
    sfx?: 'play' | 'strong' | 'deal' | 'wild' | 'uno' | 'catch' | 'pass' | 'win'
  ): void {
    if (this.startedOnline) {
      this.hooks.sendPacket({
        game: 'uno',
        k: 'state',
        state: this.cloneState(),
        sfx,
      });
    }
    this.playSfx(sfx);
    this.render();

    if (!this.startedOnline && this.state.phase === 'playing') {
      const mySlot = this.getMySlot();
      const aiSlot = this.getOppSlot();

      // If player forgot to call UNO, give a fair 2.6s window before AI catches them!
      if (this.state.unoVulnerable === mySlot && this.aiCatchTimer === null) {
        this.aiCatchTimer = window.setTimeout(() => {
          this.aiCatchTimer = null;
          if (!this.startedOnline && this.state.phase === 'playing' && this.state.unoVulnerable === mySlot) {
            this.applyActionAuthoritative(aiSlot, { act: 'catch_uno' });
          }
        }, 2600);
      }

      if (this.state.turn === aiSlot) {
        if (this.aiTimer !== null) window.clearTimeout(this.aiTimer);
        this.aiTimer = window.setTimeout(() => {
          this.aiTimer = null;
          this.runSoloAiTurn();
        }, 780);
      }
    }
  }

  private runSoloAiTurn(): void {
    if (this.startedOnline || this.state.phase !== 'playing') return;
    const aiSlot = this.getOppSlot();
    if (this.state.turn !== aiSlot) return;

    const hand = this.state.hands[aiSlot];

    // If AI just drew a playable card, play it!
    if (this.state.drawnPlayableId) {
      const drawn = hand.find((c) => c.id === this.state.drawnPlayableId);
      if (drawn) {
        const chosenColor = drawn.color === 'wild' ? this.pickBestAiColor(hand, drawn.id) : undefined;
        this.applyActionAuthoritative(aiSlot, { act: 'play', cardId: drawn.id, chosenColor });
        return;
      }
      this.applyActionAuthoritative(aiSlot, { act: 'pass_drawn' });
      return;
    }

    const playable = hand.filter((c) => isCardPlayable(c, this.state.topCard, this.state.activeColor));
    if (playable.length === 0) {
      this.applyActionAuthoritative(aiSlot, { act: 'draw' });
      return;
    }

    // Prefer non-wild action cards / matching color cards over wilds
    playable.sort((a, b) => {
      const wA = a.color === 'wild' ? 2 : a.value === 'draw2' || a.value === 'skip' || a.value === 'reverse' ? 0 : 1;
      const wB = b.color === 'wild' ? 2 : b.value === 'draw2' || b.value === 'skip' || b.value === 'reverse' ? 0 : 1;
      return wA - wB;
    });
    const pick = playable[0];

    // When AI is about to drop from 2 -> 1 card, 72% chance it remembers to call UNO beforehand
    if (hand.length === 2 && !this.state.unoSafe[aiSlot] && Math.random() < 0.72) {
      this.applyActionAuthoritative(aiSlot, { act: 'call_uno' });
      return;
    }

    const chosenColor = pick.color === 'wild' ? this.pickBestAiColor(hand, pick.id) : undefined;
    this.applyActionAuthoritative(aiSlot, { act: 'play', cardId: pick.id, chosenColor });
  }

  private pickBestAiColor(hand: UnoCard[], excludeId: string): UnoColor {
    const counts: Record<UnoColor, number> = { red: 0, yellow: 0, blue: 0, green: 0 };
    for (const c of hand) {
      if (c.id === excludeId || c.color === 'wild') continue;
      counts[c.color] += 1;
    }
    let best: UnoColor = 'red';
    let bestN = -1;
    for (const col of UNO_COLORS) {
      if (counts[col] > bestN) {
        bestN = counts[col];
        best = col;
      }
    }
    return best;
  }

  public handleMessage(msg: Extract<PartyGameMsg, { game: 'uno' }>): void {
    switch (msg.k) {
      case 'start': {
        this.clearTimers();
        this.pendingWildCardId = null;
        this.startedOnline = true;
        this.dealerSlot = this.getOppSlot();
        this.state = msg.state;
        this.open();
        this.hooks.onPlayCardDeal?.();
        this.hooks.onToast(
          `🌈 ${msg.starterName} ${tx('邀请你来一局「UNO」！', 'mengajakmu bermain UNO!')}`
        );
        break;
      }
      case 'state': {
        if (msg.state.gameId !== this.state.gameId) return;
        if (msg.state.seq < this.state.seq) return;
        this.state = msg.state;
        this.playSfx(msg.sfx);
        this.render();
        break;
      }
      case 'action': {
        if (!this.isAuthoritative()) return;
        // Allow call_uno / catch_uno even if seq advanced slightly due to latency!
        const isUnoCall = msg.act === 'call_uno' || msg.act === 'catch_uno';
        if (msg.gameId !== this.state.gameId || (!isUnoCall && msg.expectSeq !== this.state.seq)) {
          this.hooks.sendPacket({
            game: 'uno',
            k: 'state',
            state: this.cloneState(),
          });
          return;
        }
        this.applyActionAuthoritative(msg.slot, {
          act: msg.act,
          cardId: msg.cardId,
          chosenColor: msg.chosenColor,
        });
        break;
      }
      case 'sync_req': {
        if (msg.gameId !== this.state.gameId || !this.isAuthoritative()) return;
        this.hooks.sendPacket({
          game: 'uno',
          k: 'state',
          state: this.cloneState(),
        });
        break;
      }
      case 'exit': {
        if (msg.gameId && msg.gameId !== this.state.gameId) return;
        this.hooks.onToast(`🌈 ${msg.byName} ${tx('退出了 UNO 对局', 'keluar dari permainan UNO')}`);
        if (this.state.phase === 'playing') {
          this.state.phase = 'lobby';
          this.render();
        }
        break;
      }
    }
  }

  private renderUnoCardHtml(
    card: UnoCard,
    opts?: { interactive?: boolean; playable?: boolean; highlight?: boolean; big?: boolean }
  ): string {
    const glyph = cardGlyph(card.value);
    const sub = cardSubLabel(card.value);
    const cls = [
      'uno-card',
      `c-${card.color}`,
      opts?.big ? 'big' : '',
      opts?.interactive ? (opts.playable ? 'playable' : 'unplayable') : '',
      opts?.highlight ? 'just-drawn' : '',
    ]
      .filter(Boolean)
      .join(' ');
    const tag = opts?.interactive ? 'button' : 'div';
    const attrs = opts?.interactive
      ? `type="button" data-uno-card="${card.id}" ${!opts.playable ? 'disabled' : ''}`
      : '';

    return `
      <${tag} class="${cls}" ${attrs}>
        <span class="uno-corner tl">${glyph}</span>
        <span class="uno-oval">
          <span class="uno-glyph">${glyph}</span>
          ${sub ? `<span class="uno-sub">${sub}</span>` : ''}
        </span>
        <span class="uno-corner br">${glyph}</span>
      </${tag}>
    `;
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

  private render(): void {
    const mySlot = this.getMySlot();
    const oppSlot = this.getOppSlot();
    const oppName = this.getSlotName(oppSlot);
    const myHand = sortUnoHand(this.state.hands[mySlot]);
    const oppCount = this.state.hands[oppSlot].length;

    this.lounge.topCenterEl.innerHTML = `
      ${this.renderStatusPill()}
      ${
        this.state.phase !== 'lobby'
          ? `<span class="uno-top-pill">🃏 ${tx(`对手 ${oppCount} 张`, `Lawan ${oppCount}`)} · ${tx(`牌堆 ${this.state.deckCount}`, `Dek ${this.state.deckCount}`)}</span>`
          : ''
      }
    `;

    if (this.state.phase === 'finished') {
      this.lounge.setOpponent(
        oppName,
        this.state.winner === mySlot ? 'shock' : 'happy',
        this.state.winner === mySlot ? tx('👏 UNO 完胜！', '👏 Hebat!') : tx('🌈 先清手牌啦！', '🌈 Menang UNO!')
      );
    } else if (this.state.phase === 'playing') {
      const isMyTurn = this.state.turn === mySlot;
      this.lounge.setOpponent(
        oppName,
        oppCount === 1 ? 'smirk' : isMyTurn ? 'idle' : 'thinking',
        oppCount === 1
          ? tx('🔥 对手仅剩 1 张！', '🔥 Lawan sisa 1 kartu!')
          : isMyTurn
            ? tx(`手牌 ${oppCount} 张 · 轮到你`, `${oppCount} kartu · Giliranmu`)
            : tx(`手牌 ${oppCount} 张 · 出牌中…`, `${oppCount} kartu · Main…`)
      );
    } else {
      this.lounge.setOpponent(oppName, 'idle', PARTY_TEXT.loungeReady());
    }

    if (this.state.phase === 'lobby') {
      this.lounge.bottomStatusEl.innerHTML = '';
      this.panelEl.innerHTML = `
        <div class="pg-lobby-box uno-lobby">
          <div class="uno-lobby-title">🌈 ${tx('UNO · 经典 108 张双人卡牌', 'UNO · 108 Kartu Klasik 1v1')}</div>
          <div class="uno-preview-cards">
            <span class="uno-mini-badge c-red">7</span>
            <span class="uno-mini-badge c-yellow">⇄</span>
            <span class="uno-mini-badge c-blue">+2</span>
            <span class="uno-mini-badge c-green">⊘</span>
            <span class="uno-mini-badge c-wild">+4</span>
          </div>
          <div class="pg-rule-note">
            ${tx(
              '每人 7 张牌，跟同色 / 同数字 / 同符号或万能变色牌！双人局中「反转 ⇄」等同于「跳过 ⊘」可连出。剩 1 张时别忘大喊 UNO!，否则会被对手抓包罚摸 2 张！',
              'Tiap pemain dapat 7 kartu. Cocokkan warna, angka, simbol, atau pakai kartu Wild! Dalam mode 2 pemain, Reverse = Skip (main lagi). Jangan lupa klik UNO saat sisa 1 kartu!'
            )}
          </div>
          <button type="button" class="tl-glass-btn primary full-w" id="uno-start-btn">${PARTY_TEXT.startMatch()}</button>
        </div>
      `;
      this.panelEl.querySelector('#uno-start-btn')?.addEventListener('click', () => this.startNewMatch());
      return;
    }

    const isMyTurn = this.state.phase === 'playing' && this.state.turn === mySlot;
    const hasDrawnDecision = isMyTurn && Boolean(this.state.drawnPlayableId);
    const drawnCard = hasDrawnDecision
      ? myHand.find((c) => c.id === this.state.drawnPlayableId) ?? null
      : null;

    // Show UNO! shout button when I have 2 cards (on my turn) OR 1 card without unoSafe
    const showUnoBtn =
      this.state.phase === 'playing' &&
      ((myHand.length === 2 && isMyTurn && !this.state.unoSafe[mySlot]) ||
        (myHand.length === 1 && !this.state.unoSafe[mySlot]));

    // Show Catch button whenever opponent dropped to 1 card without calling UNO!
    const showCatchBtn =
      this.state.phase === 'playing' && this.state.unoVulnerable === oppSlot;

    const oppBacks = Array.from({ length: Math.min(10, oppCount) })
      .map(() => `<span class="uno-card-back">U</span>`)
      .join('');

    const wildModalHtml = this.pendingWildCardId
      ? `
        <div class="uno-wild-overlay">
          <div class="uno-wild-box">
            <div class="uno-wild-title">🎨 ${tx('选择接下来的生效颜色', 'Pilih Warna Selanjutnya')}</div>
            <div class="uno-wild-grid">
              <button type="button" class="uno-color-btn c-red" data-uno-color="red">${tx('红 · Merah', 'Merah')}</button>
              <button type="button" class="uno-color-btn c-yellow" data-uno-color="yellow">${tx('黄 · Kuning', 'Kuning')}</button>
              <button type="button" class="uno-color-btn c-blue" data-uno-color="blue">${tx('蓝 · Biru', 'Biru')}</button>
              <button type="button" class="uno-color-btn c-green" data-uno-color="green">${tx('绿 · Hijau', 'Hijau')}</button>
            </div>
            <button type="button" class="tl-glass-btn" id="uno-wild-cancel">${tx('取消', 'Batal')}</button>
          </div>
        </div>
      `
      : '';

    const resultHtml =
      this.state.phase === 'finished'
        ? `
          <div class="pg-result-banner uno-result">
            <div class="pg-result-title">
              ${this.state.winner === mySlot ? PARTY_TEXT.youWin() : PARTY_TEXT.partnerWin(oppName)}
            </div>
            <div class="uno-result-sub">${this.esc(this.state.lastEvent)}</div>
            <div class="pg-result-actions">
              <button type="button" class="tl-glass-btn primary" id="uno-rematch">${PARTY_TEXT.playAgain()}</button>
              <button type="button" class="tl-glass-btn" id="uno-back-hub">🎮 ${tx('返回大厅', 'Lobi')}</button>
            </div>
          </div>
        `
        : '';

    this.lounge.bottomStatusEl.innerHTML =
      this.state.phase === 'playing'
        ? `<span>${
            isMyTurn
              ? `🟢 ${tx('轮到你出牌！高亮牌可点击打出', 'Giliranmu! Kartu terang bisa dimainkan')}`
              : `⏳ ${tx(`等待 ${oppName} 出牌…`, `Menunggu ${oppName}…`)}`
          }</span>`
        : '';

    this.panelEl.innerHTML = `
      <div class="uno-opp-strip">
        <div class="uno-opp-backs">${oppBacks}</div>
        <span class="uno-opp-badge${oppCount === 1 ? ' danger' : ''}">
          ${this.esc(oppName)}: <b>${oppCount}</b> ${tx('张', 'kartu')}
          ${oppCount === 1 && this.state.unoSafe[oppSlot] ? ' · 📣 UNO!' : ''}
        </span>
      </div>

      <div class="uno-table-center">
        <button type="button" class="uno-draw-pile${isMyTurn && !hasDrawnDecision ? ' active' : ''}" id="uno-draw-btn" ${!isMyTurn || hasDrawnDecision ? 'disabled' : ''}>
          <span class="uno-draw-logo">UNO</span>
          <span class="uno-draw-count">${tx(`摸牌 (${this.state.deckCount})`, `Ambil (${this.state.deckCount})`)}</span>
        </button>

        <div class="uno-color-ring ring-${this.state.activeColor}">
          ${this.state.topCard ? this.renderUnoCardHtml(this.state.topCard, { big: true }) : ''}
          <span class="uno-active-color-pill ring-${this.state.activeColor}">
            ${tx('当前色：', 'Warna: ')}${colorName(this.state.activeColor)}
          </span>
        </div>

        <div class="uno-shout-col">
          ${
            showUnoBtn
              ? `<button type="button" class="uno-shout-btn" id="uno-call-btn">📣 UNO!</button>`
              : this.state.unoSafe[mySlot] && myHand.length <= 2
                ? `<span class="uno-safe-tag">✅ ${tx('已喊 UNO!', 'UNO Aman!')}</span>`
                : ''
          }
          ${
            showCatchBtn
              ? `<button type="button" class="uno-catch-btn" id="uno-catch-btn">🚨 ${tx('抓他没喊 UNO! (+2)', 'Tangkap! (+2)')}</button>`
              : ''
          }
        </div>
      </div>

      <div class="uno-event-bar">${this.esc(this.state.lastEvent)}</div>

      ${
        hasDrawnDecision && drawnCard
          ? `
            <div class="uno-drawn-bar">
              <span>✨ ${tx('摸到可出的牌！', 'Kartu bisa langsung dimainkan!')}</span>
              <button type="button" class="tl-glass-btn primary" id="uno-play-drawn">🃏 ${tx('直接打出', 'Mainkan')}</button>
              <button type="button" class="tl-glass-btn" id="uno-pass-drawn">⏭️ ${tx('跳过保留', 'Lewat')}</button>
            </div>
          `
          : ''
      }

      ${resultHtml}

      ${
        this.state.phase === 'playing'
          ? `
            <div class="uno-hand-wrap">
              ${myHand
                .map((c) => {
                  const canPlay =
                    isMyTurn &&
                    (!hasDrawnDecision || c.id === this.state.drawnPlayableId) &&
                    isCardPlayable(c, this.state.topCard, this.state.activeColor);
                  return this.renderUnoCardHtml(c, {
                    interactive: true,
                    playable: canPlay,
                    highlight: c.id === this.state.drawnPlayableId,
                  });
                })
                .join('')}
            </div>
          `
          : ''
      }

      ${wildModalHtml}
    `;

    // Event bindings
    this.panelEl.querySelectorAll<HTMLButtonElement>('[data-uno-card]').forEach((btn) => {
      btn.addEventListener('click', () => this.handleCardClick(btn.dataset.unoCard!));
    });
    this.panelEl.querySelector('#uno-draw-btn')?.addEventListener('click', () => {
      if (!isMyTurn || hasDrawnDecision) return;
      this.dispatchAction({ act: 'draw' });
    });
    this.panelEl.querySelector('#uno-play-drawn')?.addEventListener('click', () => {
      if (this.state.drawnPlayableId) this.handleCardClick(this.state.drawnPlayableId);
    });
    this.panelEl.querySelector('#uno-pass-drawn')?.addEventListener('click', () => {
      this.dispatchAction({ act: 'pass_drawn' });
    });
    this.panelEl.querySelector('#uno-call-btn')?.addEventListener('click', () => {
      this.dispatchAction({ act: 'call_uno' });
    });
    this.panelEl.querySelector('#uno-catch-btn')?.addEventListener('click', () => {
      this.dispatchAction({ act: 'catch_uno' });
    });
    this.panelEl.querySelectorAll<HTMLButtonElement>('[data-uno-color]').forEach((btn) => {
      btn.addEventListener('click', () => this.confirmWildColor(btn.dataset.unoColor as UnoColor));
    });
    this.panelEl.querySelector('#uno-wild-cancel')?.addEventListener('click', () => {
      this.pendingWildCardId = null;
      this.hooks.onPlayPop(460);
      this.render();
    });
    this.panelEl.querySelector('#uno-rematch')?.addEventListener('click', () => this.startNewMatch());
    this.panelEl.querySelector('#uno-back-hub')?.addEventListener('click', () => {
      this.close(false);
      this.hooks.onBackToLobby?.();
    });
  }

  private esc(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
}
