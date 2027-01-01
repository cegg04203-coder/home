import { PARTY_TEXT, tx } from '../../i18n';
import { TabletopLounge } from '../../ui/tabletopLounge';
import type {
  PartyGameHooks,
  PartyGameMsg,
  PartySlot,
  SevenFiveCard,
  SevenFiveRank,
  SevenFiveSuit,
  SevenFiveSyncState,
} from './types';

/**
 * Canonical 7-Jokers-5-2-3 rank strength (higher number = stronger):
 * 7 > BJ > SJ > 5 > 2 > 3 > A > K > Q > J > 10 > 9 > 8 > 6 > 4
 */
export const SF_RANK_POWER: Record<SevenFiveRank, number> = {
  '4': 0,
  '6': 1,
  '8': 2,
  '9': 3,
  '10': 4,
  J: 5,
  Q: 6,
  K: 7,
  A: 8,
  '3': 9,
  '2': 10,
  '5': 11,
  SJ: 12,
  BJ: 13,
  '7': 14,
};

const REGULAR_RANKS: SevenFiveRank[] = [
  '4',
  '6',
  '8',
  '9',
  '10',
  'J',
  'Q',
  'K',
  'A',
  '3',
  '2',
  '5',
  '7',
];
const SUITS: SevenFiveSuit[] = ['S', 'H', 'C', 'D'];
const HAND_TARGET = 5;

export function getCardPoints(card: SevenFiveCard): number {
  if (card.rank === '5') return 5;
  if (card.rank === '10' || card.rank === 'K') return 10;
  return 0;
}

export function sumCardsPoints(cards: SevenFiveCard[]): number {
  return cards.reduce((acc, c) => acc + getCardPoints(c), 0);
}

type SfComboKind = 'single' | 'pair' | 'triple' | 'quad' | 'bomb' | 'rocket';

interface SfCombo {
  kind: SfComboKind;
  count: number;
  power: number;
  rank: SevenFiveRank;
}

function classifyCombo(cards: SevenFiveCard[], bombMode: boolean): SfCombo | null {
  const n = cards.length;
  if (n === 0 || n > 4) return null;
  if (n === 1) {
    return { kind: 'single', count: 1, power: SF_RANK_POWER[cards[0].rank], rank: cards[0].rank };
  }
  if (n === 2) {
    const ranks = new Set(cards.map((c) => c.rank));
    if (bombMode && ranks.has('BJ') && ranks.has('SJ')) {
      return { kind: 'rocket', count: 2, power: 100, rank: 'BJ' };
    }
    if (ranks.size === 1) {
      const r = cards[0].rank;
      return { kind: 'pair', count: 2, power: SF_RANK_POWER[r], rank: r };
    }
    return null;
  }
  const firstRank = cards[0].rank;
  if (!cards.every((c) => c.rank === firstRank)) return null;
  if (n === 3) {
    return { kind: 'triple', count: 3, power: SF_RANK_POWER[firstRank], rank: firstRank };
  }
  if (n === 4) {
    return {
      kind: bombMode ? 'bomb' : 'quad',
      count: 4,
      power: SF_RANK_POWER[firstRank],
      rank: firstRank,
    };
  }
  return null;
}

function canBeat(next: SfCombo, prev: SfCombo | null, bombMode: boolean): boolean {
  if (!prev) return true;
  if (bombMode) {
    if (next.kind === 'rocket') return true;
    if (prev.kind === 'rocket') return false;
    if (next.kind === 'bomb') {
      if (prev.kind !== 'bomb') return true;
      return next.power > prev.power;
    }
    if (prev.kind === 'bomb') return false;
  }
  return next.kind === prev.kind && next.count === prev.count && next.power > prev.power;
}

function rankDisplay(rank: SevenFiveRank): string {
  if (rank === 'BJ') return tx('大王', 'JKR+');
  if (rank === 'SJ') return tx('小王', 'JKR');
  return rank;
}

function comboLabel(combo: SfCombo): string {
  const r = rankDisplay(combo.rank);
  switch (combo.kind) {
    case 'rocket':
      return tx('💥 王炸！', '💥 Roket Joker!');
    case 'bomb':
      return tx(`💣 四张炸 ${r}`, `💣 Bom 4×${r}`);
    case 'quad':
      return tx(`四张 ${r}`, `4×${r}`);
    case 'triple':
      return tx(`三张 ${r}`, `3×${r}`);
    case 'pair':
      return tx(`对 ${r}`, `Sepasang ${r}`);
    default:
      return `${r}`;
  }
}

function createShuffledDeck(): SevenFiveCard[] {
  const deck: SevenFiveCard[] = [];
  for (const suit of SUITS) {
    for (const rank of REGULAR_RANKS) {
      deck.push({ id: `${suit}_${rank}`, rank, suit });
    }
  }
  deck.push({ id: 'J_SJ', rank: 'SJ', suit: 'J' });
  deck.push({ id: 'J_BJ', rank: 'BJ', suit: 'J' });
  // Fisher-Yates shuffle
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function sortHandCards(cards: SevenFiveCard[], desc: boolean): SevenFiveCard[] {
  return [...cards].sort((a, b) => {
    const diff = SF_RANK_POWER[b.rank] - SF_RANK_POWER[a.rank];
    if (diff !== 0) return desc ? diff : -diff;
    return a.id.localeCompare(b.id);
  });
}

function findValidPlays(
  hand: SevenFiveCard[],
  prevCards: SevenFiveCard[] | null,
  bombMode: boolean
): SevenFiveCard[][] {
  const prevCombo = prevCards ? classifyCombo(prevCards, bombMode) : null;
  const byRank = new Map<SevenFiveRank, SevenFiveCard[]>();
  for (const c of hand) {
    const arr = byRank.get(c.rank) ?? [];
    arr.push(c);
    byRank.set(c.rank, arr);
  }

  const results: Array<{ cards: SevenFiveCard[]; combo: SfCombo }> = [];

  for (const [, group] of byRank) {
    // Singles, pairs, triples, quads
    for (let k = 1; k <= Math.min(4, group.length); k++) {
      const subset = group.slice(0, k);
      const combo = classifyCombo(subset, bombMode);
      if (combo && canBeat(combo, prevCombo, bombMode)) {
        results.push({ cards: subset, combo });
      }
    }
  }

  // Rocket (BJ + SJ)
  if (bombMode && byRank.has('BJ') && byRank.has('SJ')) {
    const rocketCards = [byRank.get('BJ')![0], byRank.get('SJ')![0]];
    const combo = classifyCombo(rocketCards, true);
    if (combo && canBeat(combo, prevCombo, true)) {
      results.push({ cards: rocketCards, combo });
    }
  }

  // Sort weakest first so hints preserve high cards & bombs
  results.sort((a, b) => {
    const bombA = a.combo.kind === 'rocket' ? 2 : a.combo.kind === 'bomb' ? 1 : 0;
    const bombB = b.combo.kind === 'rocket' ? 2 : b.combo.kind === 'bomb' ? 1 : 0;
    if (bombA !== bombB) return bombA - bombB;
    if (a.combo.power !== b.combo.power) return a.combo.power - b.combo.power;
    return a.combo.count - b.combo.count;
  });

  return results.map((r) => r.cards);
}

export class SevenFiveGame {
  private hooks: PartyGameHooks;
  private lounge: TabletopLounge;
  private panelEl: HTMLDivElement;

  private isOpen = false;
  private startedOnline = false;
  /** The slot that owns the authoritative deck in the current match */
  private dealerSlot: PartySlot = 'host';
  private deck: SevenFiveCard[] = [];

  private state: SevenFiveSyncState = {
    gameId: '',
    seq: 0,
    bombMode: false,
    phase: 'lobby',
    turn: 'host',
    hands: { host: [], guest: [] },
    deckCount: 54,
    scores: { host: 0, guest: 0 },
    trickCards: [],
    trickPoints: 0,
    lastPlay: null,
    lastEvent: '',
    winner: null,
  };

  private selectedIds = new Set<string>();
  private sortDesc = true;
  private hintIndex = 0;
  private aiTimer: number | null = null;

  constructor(hooks: PartyGameHooks) {
    this.hooks = hooks;
    this.lounge = new TabletopLounge({
      id: 'party-sevenfive-modal',
      title: tx('🃏 七王五二三', '🃏 7-Joker-5-2-3'),
      perspective: 'flat',
      extraClass: 'tl-sevenfive',
      onExit: () => this.close(this.isActiveMatch()),
      onEmote: (em) => this.hooks.onEmote?.(em),
    });

    this.panelEl = document.createElement('div');
    this.panelEl.className = 'sf-root';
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
    return tx('牌桌 AI', 'Bot Kartu');
  }

  private renderTopActions(): void {
    this.lounge.topActionsEl.innerHTML = `
      <button type="button" class="tl-glass-btn" data-sf-lobby>🎮 ${tx('返回大厅', 'Lobi')}</button>
      <button type="button" class="tl-glass-btn" data-sf-restart>🔄 ${tx('重开', 'Ulang')}</button>
    `;
    this.lounge.topActionsEl.querySelector('[data-sf-lobby]')?.addEventListener('click', () => {
      this.close(this.isActiveMatch());
      this.hooks.onBackToLobby?.();
    });
    this.lounge.topActionsEl.querySelector('[data-sf-restart]')?.addEventListener('click', () => {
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
        game: 'sevenfive',
        k: 'exit',
        gameId: this.state.gameId,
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
    this.lounge.setTitle(tx('🃏 七王五二三', '🃏 7-Joker-5-2-3'));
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
        game: 'sevenfive',
        k: 'state',
        state: this.cloneState(),
      });
    } else {
      this.hooks.sendPacket({
        game: 'sevenfive',
        k: 'sync_req',
        gameId: this.state.gameId,
        slot: this.getMySlot(),
      });
    }
  }

  private cloneState(): SevenFiveSyncState {
    return {
      ...this.state,
      hands: {
        host: this.state.hands.host.map((c) => ({ ...c })),
        guest: this.state.hands.guest.map((c) => ({ ...c })),
      },
      scores: { ...this.state.scores },
      trickCards: this.state.trickCards.map((c) => ({ ...c })),
      lastPlay: this.state.lastPlay
        ? {
            slot: this.state.lastPlay.slot,
            cards: this.state.lastPlay.cards.map((c) => ({ ...c })),
            label: this.state.lastPlay.label,
          }
        : null,
    };
  }

  private startNewMatch(): void {
    this.clearTimers();
    const online = this.isOnline();
    this.startedOnline = online;
    const mySlot = this.getMySlot();
    this.dealerSlot = mySlot;
    this.deck = createShuffledDeck();
    this.selectedIds.clear();
    this.hintIndex = 0;

    const hostHand = this.deck.splice(0, HAND_TARGET);
    const guestHand = this.deck.splice(0, HAND_TARGET);
    const firstTurn: PartySlot = online ? mySlot : mySlot;

    this.state = {
      gameId: `sf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      seq: 1,
      bombMode: this.state.bombMode,
      phase: 'playing',
      turn: firstTurn,
      hands: { host: hostHand, guest: guestHand },
      deckCount: this.deck.length,
      scores: { host: 0, guest: 0 },
      trickCards: [],
      trickPoints: 0,
      lastPlay: null,
      lastEvent: tx('发牌完成！每人 5 张，先手出牌～', 'Kartu dibagikan! 5 kartu tiap pemain.'),
      winner: null,
    };

    this.hooks.onPlayCardDeal?.();
    if (online) {
      this.hooks.sendPacket({
        game: 'sevenfive',
        k: 'start',
        state: this.cloneState(),
        starterName: this.hooks.getLocalName(),
      });
      this.hooks.onSystemChat(
        `🃏 ${this.hooks.getLocalName()} ${tx('发起了「七王五二三」扑克对局！', 'memulai 7-Joker-5-2-3!')}`
      );
    }
    this.render();
  }

  private toggleBombMode(next: boolean): void {
    this.state.bombMode = next;
    this.hooks.onPlayPop(next ? 680 : 520);
    if (this.isOnline()) {
      this.hooks.sendPacket({ game: 'sevenfive', k: 'rule', bombMode: next });
    }
    this.render();
  }

  private toggleSelectCard(cardId: string): void {
    if (this.state.phase !== 'playing') return;
    if (this.selectedIds.has(cardId)) {
      this.selectedIds.delete(cardId);
      this.hooks.onPlayPop(460);
    } else {
      this.selectedIds.add(cardId);
      this.hooks.onPlayPop(600);
    }
    this.render();
  }

  private triggerHint(): void {
    if (this.state.phase !== 'playing') return;
    const mySlot = this.getMySlot();
    if (this.state.turn !== mySlot) return;

    const myHand = sortHandCards(this.state.hands[mySlot], this.sortDesc);
    const prevCards = this.state.lastPlay && this.state.lastPlay.slot !== mySlot ? this.state.lastPlay.cards : null;
    const plays = findValidPlays(myHand, prevCards, this.state.bombMode);
    if (plays.length === 0) {
      this.selectedIds.clear();
      this.hooks.onPlayLowThud();
      this.hooks.onToast(tx('当前没有能压过的牌，可点击「不要」过牌～', 'Tidak ada kartu lebih kuat, klik Lewat!'));
      this.render();
      return;
    }
    const pick = plays[this.hintIndex % plays.length];
    this.hintIndex += 1;
    this.selectedIds = new Set(pick.map((c) => c.id));
    this.hooks.onPlayPop(660);
    this.render();
  }

  private requestPlaySelected(): void {
    const mySlot = this.getMySlot();
    if (this.state.phase !== 'playing' || this.state.turn !== mySlot) return;
    const myHand = this.state.hands[mySlot];
    const chosen = myHand.filter((c) => this.selectedIds.has(c.id));
    if (chosen.length === 0) {
      this.hooks.onPlayLowThud();
      this.hooks.onToast(tx('请先点选要出的牌！', 'Pilih kartu terlebih dahulu!'));
      return;
    }

    const combo = classifyCombo(chosen, this.state.bombMode);
    const prevCards =
      this.state.lastPlay && this.state.lastPlay.slot !== mySlot ? this.state.lastPlay.cards : null;
    const prevCombo = prevCards ? classifyCombo(prevCards, this.state.bombMode) : null;

    if (!combo) {
      this.hooks.onPlayLowThud();
      this.hooks.onToast(
        this.state.bombMode
          ? tx('只能出单张、同点数对子/三张/四张炸或王炸哦！', 'Hanya boleh tunggal, pair/triple/bom sama, atau roket Joker!')
          : tx('只能出单张或同点数的对子 / 三张 / 四张哦！', 'Hanya boleh tunggal atau kartu bernilai sama!')
      );
      return;
    }
    if (!canBeat(combo, prevCombo, this.state.bombMode)) {
      this.hooks.onPlayLowThud();
      this.hooks.onToast(tx('这手牌压不过上家哦，试试更大的牌或点「提示」！', 'Kartu belum cukup kuat, coba kartu lebih besar!'));
      return;
    }

    const cardIds = chosen.map((c) => c.id);
    this.selectedIds.clear();
    this.hintIndex = 0;

    if (this.isAuthoritative()) {
      this.applyPlayAuthoritative(mySlot, cardIds);
    } else {
      this.hooks.sendPacket({
        game: 'sevenfive',
        k: 'action',
        gameId: this.state.gameId,
        expectSeq: this.state.seq,
        slot: mySlot,
        act: 'play',
        cardIds,
        senderName: this.hooks.getLocalName(),
      });
    }
  }

  private requestPass(): void {
    const mySlot = this.getMySlot();
    if (this.state.phase !== 'playing' || this.state.turn !== mySlot) return;
    if (!this.state.lastPlay || this.state.lastPlay.slot === mySlot) {
      this.hooks.onPlayLowThud();
      this.hooks.onToast(tx('你是本轮先手，必须先出牌哦！', 'Kamu yang mulai ronde, wajib keluarkan kartu!'));
      return;
    }
    this.selectedIds.clear();
    this.hintIndex = 0;

    if (this.isAuthoritative()) {
      this.applyPassAuthoritative(mySlot);
    } else {
      this.hooks.sendPacket({
        game: 'sevenfive',
        k: 'action',
        gameId: this.state.gameId,
        expectSeq: this.state.seq,
        slot: mySlot,
        act: 'pass',
        senderName: this.hooks.getLocalName(),
      });
    }
  }

  private refillHands(trickWinner: PartySlot): void {
    const loser: PartySlot = trickWinner === 'host' ? 'guest' : 'host';
    const needW = Math.max(0, HAND_TARGET - this.state.hands[trickWinner].length);
    const needL = Math.max(0, HAND_TARGET - this.state.hands[loser].length);
    const totalNeed = needW + needL;

    if (this.deck.length >= totalNeed) {
      // Winner draws first, then loser
      if (needW > 0) this.state.hands[trickWinner].push(...this.deck.splice(0, needW));
      if (needL > 0) this.state.hands[loser].push(...this.deck.splice(0, needL));
    } else {
      // Deck short: split evenly alternating 1-by-1 starting with trickWinner
      let cur: PartySlot = trickWinner;
      while (this.deck.length > 0) {
        const other: PartySlot = cur === 'host' ? 'guest' : 'host';
        if (this.state.hands[cur].length < HAND_TARGET) {
          this.state.hands[cur].push(this.deck.shift()!);
          cur = other;
        } else if (this.state.hands[other].length < HAND_TARGET) {
          this.state.hands[other].push(this.deck.shift()!);
        } else {
          break;
        }
      }
    }
    this.state.deckCount = this.deck.length;
  }

  private finishMatch(finalWinnerNote: string): void {
    this.state.phase = 'finished';
    if (this.state.scores.host > this.state.scores.guest) {
      this.state.winner = 'host';
    } else if (this.state.scores.guest > this.state.scores.host) {
      this.state.winner = 'guest';
    } else {
      this.state.winner = 'draw';
    }
    this.state.lastEvent = finalWinnerNote;
  }

  private applyPlayAuthoritative(slot: PartySlot, cardIds: string[]): void {
    if (this.state.phase !== 'playing' || this.state.turn !== slot) return;
    const hand = this.state.hands[slot];
    const idSet = new Set(cardIds);
    const played = hand.filter((c) => idSet.has(c.id));
    if (played.length !== cardIds.length) return;

    const combo = classifyCombo(played, this.state.bombMode);
    const prevCards =
      this.state.lastPlay && this.state.lastPlay.slot !== slot ? this.state.lastPlay.cards : null;
    const prevCombo = prevCards ? classifyCombo(prevCards, this.state.bombMode) : null;
    if (!combo || !canBeat(combo, prevCombo, this.state.bombMode)) return;

    this.state.hands[slot] = hand.filter((c) => !idSet.has(c.id));
    this.state.trickCards.push(...played);
    this.state.trickPoints += sumCardsPoints(played);
    const label = comboLabel(combo);
    this.state.lastPlay = { slot, cards: played, label };
    const other: PartySlot = slot === 'host' ? 'guest' : 'host';
    const isStrong = combo.kind === 'rocket' || combo.kind === 'bomb' || combo.power >= 12;

    let sfx: 'play' | 'strong' | 'score' | 'win' = isStrong ? 'strong' : 'play';

    // End game if deck is empty and actor emptied their hand
    if (this.deck.length === 0 && this.state.hands[slot].length === 0) {
      const gained = this.state.trickPoints;
      this.state.scores[slot] += gained;
      this.state.trickPoints = 0;
      this.state.trickCards = [];
      this.finishMatch(
        gained > 0
          ? tx(
              `${this.getSlotName(slot)} 出完最后手牌并收走桌面 ${gained} 分，终局结算！`,
              `${this.getSlotName(slot)} menghabiskan kartu & meraih ${gained} poin!`
            )
          : tx(
              `${this.getSlotName(slot)} 出完最后手牌，终局结算！`,
              `${this.getSlotName(slot)} menghabiskan kartu terakhir!`
            )
      );
      sfx = 'win';
    } else if (this.state.hands[other].length === 0) {
      // Opponent had 0 cards left while deck still had cards -> actor immediately wins trick & both refill!
      const gained = this.state.trickPoints;
      this.state.scores[slot] += gained;
      this.state.trickCards = [];
      this.state.trickPoints = 0;
      this.state.lastPlay = null;
      this.refillHands(slot);
      this.state.turn = slot;
      this.state.lastEvent =
        gained > 0
          ? tx(
              `${this.getSlotName(slot)} 压牌收走 ${gained} 分并先手补牌！`,
              `${this.getSlotName(slot)} meraih ${gained} poin & ambil kartu duluan!`
            )
          : tx(
              `${this.getSlotName(slot)} 赢得本轮，双方自动补牌！`,
              `${this.getSlotName(slot)} menang ronde & ambil kartu!`
            );
      sfx = gained > 0 ? 'score' : 'play';
    } else {
      this.state.turn = other;
      this.state.lastEvent = tx(
        `${this.getSlotName(slot)} 出牌：${label}`,
        `${this.getSlotName(slot)} main: ${label}`
      );
    }

    this.state.seq += 1;
    this.broadcastAndRender(sfx);
  }

  private applyPassAuthoritative(slot: PartySlot): void {
    if (this.state.phase !== 'playing' || this.state.turn !== slot) return;
    if (!this.state.lastPlay || this.state.lastPlay.slot === slot) return;

    const trickWinner = this.state.lastPlay.slot;
    const gained = this.state.trickPoints;
    this.state.scores[trickWinner] += gained;
    this.state.trickCards = [];
    this.state.trickPoints = 0;
    this.state.lastPlay = null;

    this.refillHands(trickWinner);

    let sfx: 'pass' | 'score' | 'win' = gained > 0 ? 'score' : 'pass';
    if (this.deck.length === 0 && (this.state.hands.host.length === 0 || this.state.hands.guest.length === 0)) {
      this.finishMatch(
        tx(
          `牌堆已空且手牌出尽！${this.getSlotName(trickWinner)} 拿下尾轮 ${gained} 分`,
          `Dek habis! ${this.getSlotName(trickWinner)} meraih ${gained} poin terakhir`
        )
      );
      sfx = 'win';
    } else {
      this.state.turn = trickWinner;
      this.state.lastEvent =
        gained > 0
          ? tx(
              `${this.getSlotName(slot)} 不要 → ${this.getSlotName(trickWinner)} 收走 ${gained} 分并先补牌！`,
              `${this.getSlotName(slot)} lewat → ${this.getSlotName(trickWinner)} dapat ${gained} poin!`
            )
          : tx(
              `${this.getSlotName(slot)} 不要 → ${this.getSlotName(trickWinner)} 赢得本轮并先补牌`,
              `${this.getSlotName(slot)} lewat → ${this.getSlotName(trickWinner)} menang ronde`
            );
    }

    this.state.seq += 1;
    this.broadcastAndRender(sfx);
  }

  private playSfx(sfx?: 'play' | 'strong' | 'pass' | 'score' | 'deal' | 'win'): void {
    switch (sfx) {
      case 'strong':
        this.hooks.onPlayCardPlay?.(true);
        this.lounge.shakeTable(260);
        break;
      case 'play':
        this.hooks.onPlayCardPlay?.(false);
        break;
      case 'pass':
        this.hooks.onPlayCardPass?.();
        break;
      case 'score':
        this.hooks.onPlayCardScore?.();
        this.lounge.flashSpotlight('gold', 520);
        break;
      case 'deal':
        this.hooks.onPlayCardDeal?.();
        break;
      case 'win':
        if (this.state.winner === this.getMySlot()) {
          this.hooks.onPlayCelebration();
          this.hooks.onCelebrationBurst();
          this.hooks.onSystemChat(
            `🃏 ${this.hooks.getLocalName()} ${tx(
              `以 ${this.state.scores[this.getMySlot()]} 分赢得「七王五二三」胜利！`,
              `menang 7-Joker-5-2-3 dengan ${this.state.scores[this.getMySlot()]} poin!`
            )}`,
            true
          );
        } else if (this.state.winner === 'draw') {
          this.hooks.onPlayCardScore?.();
        } else {
          this.hooks.onPlayLowThud();
        }
        break;
    }
  }

  private broadcastAndRender(sfx?: 'play' | 'strong' | 'pass' | 'score' | 'deal' | 'win'): void {
    if (this.startedOnline) {
      this.hooks.sendPacket({
        game: 'sevenfive',
        k: 'state',
        state: this.cloneState(),
        sfx,
      });
    }
    this.playSfx(sfx);
    this.render();

    if (!this.startedOnline && this.state.phase === 'playing' && this.state.turn !== this.getMySlot()) {
      this.clearTimers();
      this.aiTimer = window.setTimeout(() => {
        this.aiTimer = null;
        this.runSoloAiTurn();
      }, 720);
    }
  }

  private runSoloAiTurn(): void {
    if (this.startedOnline || this.state.phase !== 'playing') return;
    const aiSlot = this.getOppSlot();
    if (this.state.turn !== aiSlot) return;

    const hand = this.state.hands[aiSlot];
    const prevCards =
      this.state.lastPlay && this.state.lastPlay.slot !== aiSlot ? this.state.lastPlay.cards : null;
    const options = findValidPlays(hand, prevCards, this.state.bombMode);

    if (options.length === 0) {
      this.applyPassAuthoritative(aiSlot);
      return;
    }

    if (!prevCards) {
      // Leading a new trick: prefer shedding low non-point cards, or pair of low cards
      const nonPoint = options.filter((cards) => sumCardsPoints(cards) === 0);
      const pool = nonPoint.length > 0 ? nonPoint : options;
      // Avoid leading with rocket/bomb unless forced
      const safe = pool.filter((cards) => {
        const c = classifyCombo(cards, this.state.bombMode);
        return c && c.kind !== 'rocket' && c.kind !== 'bomb';
      });
      const pick = (safe.length > 0 ? safe : pool)[0];
      this.applyPlayAuthoritative(
        aiSlot,
        pick.map((c) => c.id)
      );
      return;
    }

    // Responding to player's play: value trick points!
    const potPts = this.state.trickPoints;
    const best = options[0];
    const bestCombo = classifyCombo(best, this.state.bombMode)!;

    // If pot has 0 points and cheapest counter requires burning a Joker/7/Bomb, pass!
    if (potPts === 0 && (bestCombo.power >= 12 || bestCombo.kind === 'bomb' || bestCombo.kind === 'rocket')) {
      if (this.state.deckCount > 0) {
        this.applyPassAuthoritative(aiSlot);
        return;
      }
    }
    // If pot has >= 10 points, happily beat with cheapest valid counter (even high card / bomb!)
    // If pot is 5 points and cheapest counter is a rocket/bomb, pass unless deck is almost empty
    if (potPts <= 5 && (bestCombo.kind === 'bomb' || bestCombo.kind === 'rocket') && this.state.deckCount > 6) {
      this.applyPassAuthoritative(aiSlot);
      return;
    }

    this.applyPlayAuthoritative(
      aiSlot,
      best.map((c) => c.id)
    );
  }

  public handleMessage(msg: Extract<PartyGameMsg, { game: 'sevenfive' }>): void {
    switch (msg.k) {
      case 'start': {
        this.clearTimers();
        this.startedOnline = true;
        this.dealerSlot = this.getOppSlot();
        this.state = msg.state;
        this.selectedIds.clear();
        this.hintIndex = 0;
        this.open();
        this.hooks.onPlayCardDeal?.();
        this.hooks.onToast(
          `🃏 ${msg.starterName} ${tx('邀请你来一局「七王五二三」！', 'mengajakmu bermain 7-Joker-5-2-3!')}`
        );
        break;
      }
      case 'state': {
        if (msg.state.gameId !== this.state.gameId) return;
        if (msg.state.seq < this.state.seq) return;
        this.state = msg.state;
        // Clear any selected IDs that are no longer in my hand
        const myIds = new Set(this.state.hands[this.getMySlot()].map((c) => c.id));
        for (const id of [...this.selectedIds]) {
          if (!myIds.has(id)) this.selectedIds.delete(id);
        }
        this.playSfx(msg.sfx);
        this.render();
        break;
      }
      case 'action': {
        if (!this.isAuthoritative()) return;
        if (msg.gameId !== this.state.gameId || msg.expectSeq !== this.state.seq) {
          // Resend authoritative state so lagging guest snaps cleanly into sync
          this.hooks.sendPacket({
            game: 'sevenfive',
            k: 'state',
            state: this.cloneState(),
          });
          return;
        }
        if (msg.act === 'play' && msg.cardIds) {
          this.applyPlayAuthoritative(msg.slot, msg.cardIds);
        } else if (msg.act === 'pass') {
          this.applyPassAuthoritative(msg.slot);
        }
        break;
      }
      case 'rule': {
        this.state.bombMode = msg.bombMode;
        if (this.isOpen) this.render();
        break;
      }
      case 'sync_req': {
        if (msg.gameId !== this.state.gameId || !this.isAuthoritative()) return;
        this.hooks.sendPacket({
          game: 'sevenfive',
          k: 'state',
          state: this.cloneState(),
        });
        break;
      }
      case 'exit': {
        if (msg.gameId && msg.gameId !== this.state.gameId) return;
        this.hooks.onToast(`🃏 ${msg.byName} ${tx('退出了七王五二三', 'keluar dari 7-Joker-5-2-3')}`);
        if (this.state.phase === 'playing') {
          this.state.phase = 'lobby';
          this.render();
        }
        break;
      }
    }
  }

  private renderCardHtml(card: SevenFiveCard, opts?: { selected?: boolean; interactive?: boolean; mini?: boolean }): string {
    const suitSym =
      card.suit === 'S'
        ? '♠'
        : card.suit === 'H'
          ? '♥'
          : card.suit === 'C'
            ? '♣'
            : card.suit === 'D'
              ? '♦'
              : card.rank === 'BJ'
                ? '👑'
                : '🃏';
    const isRed = card.suit === 'H' || card.suit === 'D' || card.rank === 'BJ';
    const isJoker = card.suit === 'J';
    const pts = getCardPoints(card);
    const rankTxt = card.rank === 'BJ' ? tx('大王', 'JKR+') : card.rank === 'SJ' ? tx('小王', 'JKR') : card.rank;

    const cls = [
      'sf-card',
      isRed ? 'red' : 'black',
      isJoker ? 'joker' : '',
      pts > 0 ? 'has-pts' : '',
      opts?.selected ? 'selected' : '',
      opts?.mini ? 'mini' : '',
    ]
      .filter(Boolean)
      .join(' ');

    const tag = opts?.interactive ? 'button' : 'div';
    const attrs = opts?.interactive ? `type="button" data-sf-card="${card.id}"` : '';

    return `
      <${tag} class="${cls}" ${attrs}>
        <span class="sf-card-corner top">
          <b>${rankTxt}</b>
          <i>${suitSym}</i>
        </span>
        <span class="sf-card-center">${suitSym}</span>
        ${pts > 0 ? `<span class="sf-pts-tag">+${pts}</span>` : ''}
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
    const myScore = this.state.scores[mySlot];
    const oppScore = this.state.scores[oppSlot];
    const oppHandCount = this.state.hands[oppSlot].length;

    this.lounge.topCenterEl.innerHTML = `
      ${this.renderStatusPill()}
      ${
        this.state.phase !== 'lobby'
          ? `<span class="sf-score-pill">🏆 ${tx('我', 'Aku')} <b>${myScore}</b> : <b>${oppScore}</b> ${this.esc(oppName)}</span>`
          : ''
      }
    `;

    if (this.state.phase === 'finished') {
      this.lounge.setOpponent(
        oppName,
        this.state.winner === mySlot ? 'shock' : 'happy',
        this.state.winner === mySlot
          ? tx(`👏 你抢到 ${myScore} 分！`, `👏 Kamu dapat ${myScore} poin!`)
          : tx(`🏆 ${oppScore} 分险胜！`, `🏆 Menang ${oppScore} poin!`)
      );
    } else if (this.state.phase === 'playing') {
      const isMyTurn = this.state.turn === mySlot;
      this.lounge.setOpponent(
        oppName,
        isMyTurn ? 'idle' : 'thinking',
        isMyTurn
          ? tx(`手牌 ${oppHandCount} 张 · 轮到你出牌`, `${oppHandCount} kartu · Giliranmu`)
          : tx(`手牌 ${oppHandCount} 张 · 思考出牌中…`, `${oppHandCount} kartu · Berpikir…`)
      );
    } else {
      this.lounge.setOpponent(oppName, 'idle', PARTY_TEXT.loungeReady());
    }

    if (this.state.phase === 'lobby') {
      this.lounge.bottomStatusEl.innerHTML = '';
      this.panelEl.innerHTML = `
        <div class="pg-lobby-box sf-lobby">
          <div class="sf-lobby-title">🃏 ${tx('七王五二三 · 双人抢分扑克', '7-Joker-5-2-3 · Poker Rebut Poin')}</div>
          <div class="sf-rank-strip">
            <span class="sf-rank-lbl">${tx('牌力从大到小：', 'Urutan Kekuatan:')}</span>
            <code>7 &gt; ${tx('大王', 'JKR+')} &gt; ${tx('小王', 'JKR')} &gt; 5 &gt; 2 &gt; 3 &gt; A &gt; K &gt; Q &gt; J &gt; 10 &gt; 9 &gt; 8 &gt; 6 &gt; 4</code>
          </div>
          <div class="pg-rule-note">
            ${tx(
              '💰 全副共 100 分：5 = 5分、10 = 10分、K = 10分。每人发 5 张，压牌后对手不要即可收走本轮桌面所有分值牌并先补满 5 张！牌堆摸空且手牌出尽时高分者胜。',
              '💰 Total 100 poin: 5 = 5 poin, 10 = 10 poin, K = 10 poin. Tiap pemain pegang 5 kartu. Menangkan ronde untuk mengambil semua poin di meja & isi ulang kartu duluan!'
            )}
          </div>
          <div class="sf-mode-switch">
            <span class="sf-mode-lbl">${tx('炸弹规则：', 'Aturan Bom:')}</span>
            <button type="button" class="pg-choice-pill${!this.state.bombMode ? ' active' : ''}" data-sf-bomb="0">
              ${tx('经典无炸弹', 'Klasik (Tanpa Bom)')}
            </button>
            <button type="button" class="pg-choice-pill${this.state.bombMode ? ' active' : ''}" data-sf-bomb="1">
              💣 ${tx('含王炸与四张炸', 'Dengan Bom & Roket')}
            </button>
          </div>
          <button type="button" class="tl-glass-btn primary full-w" id="sf-start-btn">${PARTY_TEXT.startMatch()}</button>
        </div>
      `;
      this.panelEl.querySelectorAll<HTMLButtonElement>('[data-sf-bomb]').forEach((btn) => {
        btn.addEventListener('click', () => this.toggleBombMode(btn.dataset.sfBomb === '1'));
      });
      this.panelEl.querySelector('#sf-start-btn')?.addEventListener('click', () => this.startNewMatch());
      return;
    }

    const isMyTurn = this.state.phase === 'playing' && this.state.turn === mySlot;
    const canPass = isMyTurn && Boolean(this.state.lastPlay && this.state.lastPlay.slot !== mySlot);
    const myHand = sortHandCards(this.state.hands[mySlot], this.sortDesc);

    const oppBacks = Array.from({ length: Math.min(8, oppHandCount) })
      .map(() => `<span class="sf-card-back"></span>`)
      .join('');

    const lastPlayCardsHtml = this.state.lastPlay
      ? this.state.lastPlay.cards.map((c) => this.renderCardHtml(c, { mini: true })).join('')
      : `<div class="sf-table-empty">${tx('✨ 新一轮开始，请先手出牌', '✨ Ronde baru, silakan mulai')}</div>`;

    const pointChipsHtml = this.state.trickCards
      .filter((c) => getCardPoints(c) > 0)
      .map((c) => `<span class="sf-pot-chip">${c.rank}(+${getCardPoints(c)})</span>`)
      .join('');

    const resultHtml =
      this.state.phase === 'finished'
        ? `
          <div class="pg-result-banner sf-result">
            <div class="pg-result-title">
              ${
                this.state.winner === 'draw'
                  ? PARTY_TEXT.drawTitle()
                  : this.state.winner === mySlot
                    ? PARTY_TEXT.youWin()
                    : PARTY_TEXT.partnerWin(oppName)
              }
            </div>
            <div class="sf-final-scores">
              <span>${tx('我方得分', 'Skorku')}: <b>${myScore}</b></span>
              <span>VS</span>
              <span>${this.esc(oppName)}: <b>${oppScore}</b></span>
            </div>
            <div class="pg-result-actions">
              <button type="button" class="tl-glass-btn primary" id="sf-rematch">${PARTY_TEXT.playAgain()}</button>
              <button type="button" class="tl-glass-btn" id="sf-back-hub">🎮 ${tx('返回大厅', 'Lobi')}</button>
            </div>
          </div>
        `
        : '';

    this.lounge.bottomStatusEl.innerHTML =
      this.state.phase === 'playing'
        ? `<span>${
            isMyTurn
              ? `🟢 ${tx('轮到你出牌！', 'Giliranmu!')} ${this.state.bombMode ? '💣' : ''}`
              : `⏳ ${tx(`等待 ${oppName} 出牌…`, `Menunggu ${oppName}…`)}`
          }</span>`
        : '';

    this.panelEl.innerHTML = `
      <div class="sf-hud-bar">
        <div class="sf-stat-box">
          <span class="sf-stat-lbl">${tx('我方分数', 'Skorku')}</span>
          <b class="sf-stat-val mine">${myScore}</b>
        </div>
        <div class="sf-stat-box pot${this.state.trickPoints > 0 ? ' hot' : ''}">
          <span class="sf-stat-lbl">${tx('桌面累积分', 'Poin Meja')}</span>
          <b class="sf-stat-val">+${this.state.trickPoints}</b>
        </div>
        <div class="sf-stat-box">
          <span class="sf-stat-lbl">${tx('剩余牌堆', 'Sisa Dek')}</span>
          <b class="sf-stat-val">${this.state.deckCount}</b>
        </div>
        <div class="sf-stat-box">
          <span class="sf-stat-lbl">${this.esc(oppName)}</span>
          <b class="sf-stat-val opp">${oppScore}</b>
        </div>
      </div>

      <div class="sf-opp-row">
        <div class="sf-opp-backs">${oppBacks}</div>
        <span class="sf-opp-count">${tx(`对手手牌 ${oppHandCount} 张`, `Kartu lawan: ${oppHandCount}`)}</span>
      </div>

      <div class="sf-table-zone">
        <div class="sf-event-line">${this.esc(this.state.lastEvent)}</div>
        <div class="sf-played-cards">${lastPlayCardsHtml}</div>
        ${pointChipsHtml ? `<div class="sf-pot-strip">💰 ${pointChipsHtml}</div>` : ''}
      </div>

      ${resultHtml}

      ${
        this.state.phase === 'playing'
          ? `
            <div class="sf-controls-row">
              <button type="button" class="tl-glass-btn primary sf-act-btn" id="sf-play-btn" ${!isMyTurn || this.selectedIds.size === 0 ? 'disabled' : ''}>
                🃏 ${tx('出牌', 'Main')}
              </button>
              <button type="button" class="tl-glass-btn sf-act-btn" id="sf-pass-btn" ${!canPass ? 'disabled' : ''}>
                ⏭️ ${tx('不要', 'Lewat')}
              </button>
              <button type="button" class="tl-glass-btn sf-act-btn" id="sf-hint-btn" ${!isMyTurn ? 'disabled' : ''}>
                💡 ${tx('提示', 'Petunjuk')}
              </button>
              <button type="button" class="tl-glass-btn sf-sort-btn" id="sf-sort-btn" title="${tx('切换排序方向', 'Ubah urutan')}">
                ${this.sortDesc ? tx('⬇ 大→小', '⬇ Besar') : tx('⬆ 小→大', '⬆ Kecil')}
              </button>
            </div>
            <div class="sf-hand-fan">
              ${myHand.map((c) => this.renderCardHtml(c, { selected: this.selectedIds.has(c.id), interactive: true })).join('')}
            </div>
            <div class="sf-mini-order">
              7 &gt; ${tx('大王', 'JKR+')} &gt; ${tx('小王', 'JKR')} &gt; 5 &gt; 2 &gt; 3 &gt; A &gt; K &gt; Q &gt; J &gt; 10 &gt; 9 &gt; 8 &gt; 6 &gt; 4
            </div>
          `
          : ''
      }
    `;

    this.panelEl.querySelectorAll<HTMLButtonElement>('[data-sf-card]').forEach((btn) => {
      btn.addEventListener('click', () => this.toggleSelectCard(btn.dataset.sfCard!));
    });
    this.panelEl.querySelector('#sf-play-btn')?.addEventListener('click', () => this.requestPlaySelected());
    this.panelEl.querySelector('#sf-pass-btn')?.addEventListener('click', () => this.requestPass());
    this.panelEl.querySelector('#sf-hint-btn')?.addEventListener('click', () => this.triggerHint());
    this.panelEl.querySelector('#sf-sort-btn')?.addEventListener('click', () => {
      this.sortDesc = !this.sortDesc;
      this.hooks.onPlayPop(540);
      this.render();
    });
    this.panelEl.querySelector('#sf-rematch')?.addEventListener('click', () => this.startNewMatch());
    this.panelEl.querySelector('#sf-back-hub')?.addEventListener('click', () => {
      this.close(false);
      this.hooks.onBackToLobby?.();
    });
  }

  private esc(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
}
