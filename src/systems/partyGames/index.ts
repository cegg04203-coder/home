import { PARTY_TEXT, tx } from '../../i18n';
import { GobbletGame } from './gobblet';
import { SateGrillGame } from './sateGrill';
import { SnakesLaddersGame } from './snakesLadders';
import type { PartyGameHooks, PartyGameId, PartyGameMsg } from './types';
import { WordChainGame } from './wordChain';
import { WouldYouRatherGame } from './wouldYouRather';

export type { PartyGameHooks, PartyGameId, PartyGameMsg };

export interface PartyGamesHubHooks extends PartyGameHooks {
  onOpenClassicMiniGame: (tab: 'gomoku' | 'pictionary' | 'memory') => void;
  onOpenHideSeek: () => void;
  onOpenWordSync: () => void;
}

export class PartyGamesHub {
  private hooks: PartyGamesHubHooks;
  private snakes: SnakesLaddersGame;
  private gobblet: GobbletGame;
  private wyr: WouldYouRatherGame;
  private sate: SateGrillGame;
  private wordChain: WordChainGame;

  private hubOverlay: HTMLDivElement;
  private hubCard: HTMLDivElement;
  private hubOpen = false;

  constructor(hooks: PartyGamesHubHooks) {
    this.hooks = hooks;
    this.snakes = new SnakesLaddersGame(hooks);
    this.gobblet = new GobbletGame(hooks);
    this.wyr = new WouldYouRatherGame(hooks);
    this.sate = new SateGrillGame(hooks);
    this.wordChain = new WordChainGame(hooks);

    this.hubOverlay = document.createElement('div');
    this.hubOverlay.className = 'modal-overlay hidden';
    this.hubOverlay.id = 'party-games-hub-modal';

    this.hubCard = document.createElement('div');
    this.hubCard.className = 'modal-card pg-hub-card';
    this.hubOverlay.appendChild(this.hubCard);

    this.hubOverlay.addEventListener('click', (e) => {
      if (e.target === this.hubOverlay) this.closeHub();
    });
    document.body.appendChild(this.hubOverlay);
  }

  public get openState(): boolean {
    return (
      this.hubOpen ||
      this.snakes.openState ||
      this.gobblet.openState ||
      this.wyr.openState ||
      this.sate.openState ||
      this.wordChain.openState
    );
  }

  public isActiveMatch(): boolean {
    return (
      this.snakes.isActiveMatch() ||
      this.gobblet.isActiveMatch() ||
      this.wyr.isActiveMatch() ||
      this.sate.isActiveMatch() ||
      this.wordChain.isActiveMatch()
    );
  }

  public openHub(): void {
    this.hubOpen = true;
    this.hubOverlay.classList.remove('hidden');
    this.renderHub();
  }

  public closeHub(): void {
    this.hubOpen = false;
    this.hubOverlay.classList.add('hidden');
  }

  public closeTopModal(): void {
    if (this.hubOpen) {
      this.closeHub();
      return;
    }
    if (this.snakes.openState) this.snakes.close();
    else if (this.gobblet.openState) this.gobblet.close();
    else if (this.wyr.openState) this.wyr.close();
    else if (this.sate.openState) this.sate.close();
    else if (this.wordChain.openState) this.wordChain.close();
  }

  public openGame(id: PartyGameId): void {
    this.closeHub();
    switch (id) {
      case 'snakes':
        this.snakes.open();
        break;
      case 'gobblet':
        this.gobblet.open();
        break;
      case 'wyr':
        this.wyr.open();
        break;
      case 'sate':
        this.sate.open();
        break;
      case 'wordchain':
        this.wordChain.open();
        break;
    }
  }

  public handleMessage(msg: PartyGameMsg): void {
    switch (msg.game) {
      case 'snakes':
        this.snakes.handleMessage(msg);
        break;
      case 'gobblet':
        this.gobblet.handleMessage(msg);
        break;
      case 'wyr':
        this.wyr.handleMessage(msg);
        break;
      case 'sate':
        this.sate.handleMessage(msg);
        break;
      case 'wordchain':
        this.wordChain.handleMessage(msg);
        break;
    }
  }

  public refreshConnectionState(): void {
    if (this.hubOpen) this.renderHub();
    this.snakes.refreshConnectionState();
    this.gobblet.refreshConnectionState();
    this.wyr.refreshConnectionState();
    this.sate.refreshConnectionState();
    this.wordChain.refreshConnectionState();
  }

  public refreshLanguage(): void {
    if (this.hubOpen) this.renderHub();
    this.snakes.refreshLanguage();
    this.gobblet.refreshLanguage();
    this.wyr.refreshLanguage();
    this.sate.refreshLanguage();
    this.wordChain.refreshLanguage();
  }

  public resyncOnReconnect(): void {
    this.snakes.resyncOnReconnect();
    this.gobblet.resyncOnReconnect();
    this.wyr.resyncOnReconnect();
    this.sate.resyncOnReconnect();
    this.wordChain.resyncOnReconnect();
  }

  private renderHub(): void {
    const online = this.hooks.isConnected() && this.hooks.getRole() !== 'solo';
    const statusHtml = this.hooks.isReconnecting()
      ? `<span class="pg-status-pill warn">${PARTY_TEXT.reconnectingTag()}</span>`
      : online
        ? `<span class="pg-status-pill online">${PARTY_TEXT.onlineTag(this.hooks.getPartnerName())}</span>`
        : `<span class="pg-status-pill solo">${PARTY_TEXT.soloTag()}</span>`;

    this.hubCard.innerHTML = `
      <div class="modal-header">
        <h3>${PARTY_TEXT.hubTitle()}</h3>
        <button type="button" class="icon-close-btn" data-hub-close>✕</button>
      </div>
      <div class="pg-sub-row">${statusHtml}</div>
      <p class="modal-desc">${PARTY_TEXT.hubDesc()}</p>

      <div class="pg-hub-sections">
        <div class="pg-hub-sec">
          <div class="pg-hub-sec-title">${PARTY_TEXT.catBoard()}</div>
          <div class="pg-hub-grid">
            <button type="button" class="pg-hub-tile new" data-launch="snakes">
              <span class="pg-tile-ico">🎲</span>
              <span class="pg-tile-name">${tx('蛇梯棋', 'Ular Tangga')}</span>
              <span class="pg-tile-sub">${tx('掷骰攀梯', '6×6 / 8×8')}</span>
            </button>
            <button type="button" class="pg-hub-tile new" data-launch="gobblet">
              <span class="pg-tile-ico">⭕</span>
              <span class="pg-tile-name">${tx('套娃井字棋', 'Gobblet')}</span>
              <span class="pg-tile-sub">${tx('大吃小三连', '3×3 吞噬')}</span>
            </button>
            <button type="button" class="pg-hub-tile" data-launch="gomoku">
              <span class="pg-tile-ico">⚫</span>
              <span class="pg-tile-name">${tx('五子棋', 'Gomoku')}</span>
              <span class="pg-tile-sub">${tx('黑白对弈', '15×15')}</span>
            </button>
          </div>
        </div>

        <div class="pg-hub-sec">
          <div class="pg-hub-sec-title">${PARTY_TEXT.catWord()}</div>
          <div class="pg-hub-grid">
            <button type="button" class="pg-hub-tile new" data-launch="wyr">
              <span class="pg-tile-ico">⚡</span>
              <span class="pg-tile-name">${tx('默契二选一', 'Pilih Mana')}</span>
              <span class="pg-tile-sub">${tx('双盲 5 题', '28 双语卡')}</span>
            </button>
            <button type="button" class="pg-hub-tile new" data-launch="wordchain">
              <span class="pg-tile-ico">🔤</span>
              <span class="pg-tile-name">${tx('尾字接龙', 'Sambung Kata')}</span>
              <span class="pg-tile-sub">${tx('中/印 12s', '3 颗心对决')}</span>
            </button>
            <button type="button" class="pg-hub-tile" data-launch="wordsync">
              <span class="pg-tile-ico">🧠</span>
              <span class="pg-tile-name">${tx('心电感应', 'Sinkron Kata')}</span>
              <span class="pg-tile-sub">${tx('词频同频', '思维收敛')}</span>
            </button>
          </div>
        </div>

        <div class="pg-hub-sec">
          <div class="pg-hub-sec-title">${PARTY_TEXT.catAction()}</div>
          <div class="pg-hub-grid">
            <button type="button" class="pg-hub-tile new" data-launch="sate">
              <span class="pg-tile-ico">🔥</span>
              <span class="pg-tile-name">${tx('烤沙爹节奏', 'Bakar Sate')}</span>
              <span class="pg-tile-sub">${tx('30s 庭院战', '金黄 +2')}</span>
            </button>
            <button type="button" class="pg-hub-tile" data-launch="pictionary">
              <span class="pg-tile-ico">🎨</span>
              <span class="pg-tile-name">${tx('你画我猜', 'Gambar Tebak')}</span>
              <span class="pg-tile-sub">${tx('像素画板', '纯双人')}</span>
            </button>
            <button type="button" class="pg-hub-tile" data-launch="memory">
              <span class="pg-tile-ico">🃏</span>
              <span class="pg-tile-name">${tx('翻牌记忆', 'Kartu Memori')}</span>
              <span class="pg-tile-sub">${tx('纯图连击', '中/印卡组')}</span>
            </button>
            <button type="button" class="pg-hub-tile" data-launch="hideseek">
              <span class="pg-tile-ico">🙈</span>
              <span class="pg-tile-name">${tx('捉迷藏', 'Petak Umpet')}</span>
              <span class="pg-tile-sub">${tx('家具伪装', '全庄园')}</span>
            </button>
          </div>
        </div>
      </div>
    `;

    this.hubCard.querySelector('[data-hub-close]')?.addEventListener('click', () => this.closeHub());
    this.hubCard.querySelectorAll<HTMLButtonElement>('[data-launch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.launch!;
        this.hooks.onPlayPop(600);
        this.closeHub();
        if (target === 'snakes' || target === 'gobblet' || target === 'wyr' || target === 'sate' || target === 'wordchain') {
          this.openGame(target);
        } else if (target === 'gomoku' || target === 'pictionary' || target === 'memory') {
          this.hooks.onOpenClassicMiniGame(target);
        } else if (target === 'hideseek') {
          this.hooks.onOpenHideSeek();
        } else if (target === 'wordsync') {
          this.hooks.onOpenWordSync();
        }
      });
    });
  }
}
