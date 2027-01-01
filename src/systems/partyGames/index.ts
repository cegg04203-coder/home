import { PARTY_TEXT, tx } from '../../i18n';
import { BadmintonGame } from './badmintonGame';
import { BombGridGame } from './bombGrid';
import { EnergyClashGame } from './energyClash';
import { GobbletGame } from './gobblet';
import { GuessWhoGame } from './guessWho';
import { LanternMansionGame } from './lanternMansion';
import { LanternWalkMansionGame } from './lanternWalkMansion';
import { PillowDuelGame } from './pillowDuel';
import { SateGrillGame } from './sateGrill';
import { ScooterDashGame } from './scooterDash';
import { SevenFiveGame } from './sevenFive';
import { SnakesLaddersGame } from './snakesLadders';
import { TongxinGame } from './tongxinGame';
import type {
  BadmintonStatePacket,
  LanternWalkStatePacket,
  PartyGameHooks,
  PartyGameId,
  PartyGameMsg,
  PillowDuelStage,
  PillowStatePacket,
  ScooterProgressPacket,
  TongxinStatePacket,
} from './types';
import { UnoGame } from './unoGame';
import { WordChainGame } from './wordChain';
import { WouldYouRatherGame } from './wouldYouRather';

export type {
  BadmintonStatePacket,
  LanternWalkStatePacket,
  PartyGameHooks,
  PartyGameId,
  PartyGameMsg,
  PillowDuelStage,
  PillowStatePacket,
  ScooterProgressPacket,
  TongxinStatePacket,
};

export interface PartyGamesHubHooks extends PartyGameHooks {
  onOpenClassicMiniGame: (tab: 'gomoku' | 'pictionary' | 'memory') => void;
  onOpenHideSeek: () => void;
  onOpenWordSync: () => void;
  onOpenMastermind?: () => void;
  onOpenFishing?: () => void;
}

export class PartyGamesHub {
  private hooks: PartyGamesHubHooks;
  private snakes: SnakesLaddersGame;
  private gobblet: GobbletGame;
  private wyr: WouldYouRatherGame;
  private sate: SateGrillGame;
  private wordChain: WordChainGame;
  private bombGrid: BombGridGame;
  private scooterDash: ScooterDashGame;
  private energyClash: EnergyClashGame;
  private pillowDuel: PillowDuelGame;
  private badminton: BadmintonGame;
  private tongxin: TongxinGame;
  private lantern: LanternMansionGame;
  private lanternWalk: LanternWalkMansionGame;
  private guessWho: GuessWhoGame;
  private sevenFive: SevenFiveGame;
  private uno: UnoGame;

  private hubOverlay: HTMLDivElement;
  private hubCard: HTMLDivElement;
  private hubOpen = false;

  constructor(hooks: PartyGamesHubHooks) {
    this.hooks = hooks;
    const gameHooks: PartyGameHooks = {
      ...hooks,
      onBackToLobby: () => this.openHub(),
    };
    this.snakes = new SnakesLaddersGame(hooks);
    this.gobblet = new GobbletGame(hooks);
    this.wyr = new WouldYouRatherGame(hooks);
    this.sate = new SateGrillGame(hooks);
    this.wordChain = new WordChainGame(hooks);
    this.bombGrid = new BombGridGame(hooks);
    this.scooterDash = new ScooterDashGame(hooks);
    this.energyClash = new EnergyClashGame(hooks);
    this.pillowDuel = new PillowDuelGame(hooks);
    this.badminton = new BadmintonGame(hooks);
    this.tongxin = new TongxinGame(hooks);
    this.lantern = new LanternMansionGame(hooks);
    this.lanternWalk = new LanternWalkMansionGame(hooks);
    this.guessWho = new GuessWhoGame(gameHooks);
    this.sevenFive = new SevenFiveGame(gameHooks);
    this.uno = new UnoGame(gameHooks);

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
      this.wordChain.openState ||
      this.bombGrid.openState ||
      this.scooterDash.openState ||
      this.energyClash.openState ||
      this.pillowDuel.openState ||
      this.badminton.openState ||
      this.tongxin.openState ||
      this.lantern.openState ||
      this.lanternWalk.openState ||
      this.guessWho.openState ||
      this.sevenFive.openState ||
      this.uno.openState
    );
  }

  public isActiveMatch(): boolean {
    return (
      this.snakes.isActiveMatch() ||
      this.gobblet.isActiveMatch() ||
      this.wyr.isActiveMatch() ||
      this.sate.isActiveMatch() ||
      this.wordChain.isActiveMatch() ||
      this.bombGrid.isActiveMatch() ||
      this.scooterDash.isActiveMatch() ||
      this.energyClash.isActiveMatch() ||
      this.pillowDuel.isActiveMatch() ||
      this.badminton.isActiveMatch() ||
      this.tongxin.isActiveMatch() ||
      this.lantern.isActiveMatch() ||
      this.lanternWalk.isActiveMatch() ||
      this.guessWho.isActiveMatch() ||
      this.sevenFive.isActiveMatch() ||
      this.uno.isActiveMatch()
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
    else if (this.bombGrid.openState) this.bombGrid.close();
    else if (this.scooterDash.openState) this.scooterDash.close();
    else if (this.energyClash.openState) this.energyClash.close();
    else if (this.pillowDuel.openState) this.pillowDuel.close();
    else if (this.badminton.openState) this.badminton.close();
    else if (this.tongxin.openState) this.tongxin.close();
    else if (this.lantern.openState) this.lantern.close();
    else if (this.lanternWalk.openState) this.lanternWalk.close();
    else if (this.guessWho.openState) this.guessWho.close(this.guessWho.isActiveMatch());
    else if (this.sevenFive.openState) this.sevenFive.close(this.sevenFive.isActiveMatch());
    else if (this.uno.openState) this.uno.close(this.uno.isActiveMatch());
  }

  public openGame(id: PartyGameId, pillowStage?: PillowDuelStage): void {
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
      case 'bombgrid':
        this.bombGrid.open();
        break;
      case 'scooter':
        this.scooterDash.open();
        break;
      case 'energyclash':
        this.energyClash.open();
        break;
      case 'pillowduel':
        this.pillowDuel.open(pillowStage);
        break;
      case 'badminton':
        this.badminton.open();
        break;
      case 'tongxin':
        this.tongxin.open();
        break;
      case 'lantern':
        this.lantern.open();
        break;
      case 'lanternWalk':
        this.lanternWalk.open();
        break;
      case 'guesswho':
        this.guessWho.open();
        break;
      case 'sevenfive':
        this.sevenFive.open();
        break;
      case 'uno':
        this.uno.open();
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
      case 'bombgrid':
        this.bombGrid.handleMessage(msg);
        break;
      case 'scooter':
        this.scooterDash.handleMessage(msg);
        break;
      case 'energyclash':
        this.energyClash.handleMessage(msg);
        break;
      case 'pillowduel':
        this.pillowDuel.handleMessage(msg);
        break;
      case 'badminton':
        this.badminton.handleMessage(msg);
        break;
      case 'tongxin':
        this.tongxin.handleMessage(msg);
        break;
      case 'lantern':
        this.lantern.handleMessage(msg);
        break;
      case 'lanternWalk':
        this.lanternWalk.handleMessage(msg);
        break;
      case 'guesswho':
        this.guessWho.handleMessage(msg);
        break;
      case 'sevenfive':
        this.sevenFive.handleMessage(msg);
        break;
      case 'uno':
        this.uno.handleMessage(msg);
        break;
    }
  }

  public handleScooterProgress(pkt: ScooterProgressPacket): void {
    this.scooterDash.handleRemoteProgress(pkt);
  }

  public handlePillowState(pkt: PillowStatePacket): void {
    this.pillowDuel.handleRemoteState(pkt);
  }

  public handleBadmintonState(pkt: BadmintonStatePacket): void {
    this.badminton.handleRemoteState(pkt);
  }

  public handleTongxinState(pkt: TongxinStatePacket): void {
    this.tongxin.handleRemoteState(pkt);
  }

  public handleLanternWalkState(pkt: LanternWalkStatePacket): void {
    this.lanternWalk.handleRemoteState(pkt);
  }

  public refreshConnectionState(): void {
    if (this.hubOpen) this.renderHub();
    this.snakes.refreshConnectionState();
    this.gobblet.refreshConnectionState();
    this.wyr.refreshConnectionState();
    this.sate.refreshConnectionState();
    this.wordChain.refreshConnectionState();
    this.bombGrid.refreshConnectionState();
    this.scooterDash.refreshConnectionState();
    this.energyClash.refreshConnectionState();
    this.pillowDuel.refreshConnectionState();
    this.badminton.refreshConnectionState();
    this.tongxin.refreshConnectionState();
    this.lantern.refreshConnectionState();
    this.lanternWalk.refreshConnectionState();
    this.guessWho.refreshConnectionState();
    this.sevenFive.refreshConnectionState();
    this.uno.refreshConnectionState();
  }

  public refreshLanguage(): void {
    if (this.hubOpen) this.renderHub();
    this.snakes.refreshLanguage();
    this.gobblet.refreshLanguage();
    this.wyr.refreshLanguage();
    this.sate.refreshLanguage();
    this.wordChain.refreshLanguage();
    this.bombGrid.refreshLanguage();
    this.scooterDash.refreshLanguage();
    this.energyClash.refreshLanguage();
    this.pillowDuel.refreshLanguage();
    this.badminton.refreshLanguage();
    this.tongxin.refreshLanguage();
    this.lantern.refreshLanguage();
    this.lanternWalk.refreshLanguage();
    this.guessWho.refreshLanguage();
    this.sevenFive.refreshLanguage();
    this.uno.refreshLanguage();
  }

  public resyncOnReconnect(): void {
    this.snakes.resyncOnReconnect();
    this.gobblet.resyncOnReconnect();
    this.wyr.resyncOnReconnect();
    this.sate.resyncOnReconnect();
    this.wordChain.resyncOnReconnect();
    this.bombGrid.resyncOnReconnect();
    this.scooterDash.resyncOnReconnect();
    this.energyClash.resyncOnReconnect();
    this.pillowDuel.resyncOnReconnect();
    this.badminton.resyncOnReconnect();
    this.tongxin.resyncOnReconnect();
    this.lantern.resyncOnReconnect();
    this.lanternWalk.resyncOnReconnect();
    this.guessWho.resyncOnReconnect();
    this.sevenFive.resyncOnReconnect();
    this.uno.resyncOnReconnect();
  }

  private renderHub(): void {
    const online = this.hooks.isConnected() && this.hooks.getRole() !== 'solo';
    const diag = this.hooks.getNetworkDiagnostics?.();
    const pillowNetTag = !online
      ? tx('单人 AI 陪练', 'Latihan AI')
      : diag?.channel === 'P2P'
        ? tx('P2P 丝滑推荐', 'P2P Lancar')
        : tx('MQTT 兜底联机', 'MQTT Cadangan');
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
          <div class="pg-hub-sec-title">⭐ ${tx('核心精选 · 优先推荐', 'Pilihan Utama')}</div>
          <div class="pg-hub-grid">
            <button type="button" class="pg-hub-tile new" data-launch="guesswho">
              <span class="pg-tile-ico">🕵️</span>
              <span class="pg-tile-name">${tx('猜猜我是谁', 'Tebak Siapa?')}</span>
              <span class="pg-tile-sub">${tx('24人像素推理 · 翻牌排除', '24 Karakter · Ya/Tidak')}</span>
            </button>
            <button type="button" class="pg-hub-tile new" data-launch="sevenfive">
              <span class="pg-tile-ico">🃏</span>
              <span class="pg-tile-name">${tx('七王五二三', '7-Joker-5-2-3')}</span>
              <span class="pg-tile-sub">${tx('经典抢分扑克 · 含炸弹开关', 'Poker 100 Poin · Mode Bom')}</span>
            </button>
            <button type="button" class="pg-hub-tile new" data-launch="uno">
              <span class="pg-tile-ico">🌈</span>
              <span class="pg-tile-name">${tx('UNO 经典卡牌', 'UNO Klasik')}</span>
              <span class="pg-tile-sub">${tx('108张双人 · 喊UNO抓包', '108 Kartu · Teriak UNO!')}</span>
            </button>
            <button type="button" class="pg-hub-tile new" data-launch="mastermind">
              <span class="pg-tile-ico">🔐</span>
              <span class="pg-tile-name">${tx('颜色密码', 'Kode Warna')}</span>
              <span class="pg-tile-sub">${tx('经典 1A2B 推理', 'Mastermind 1A2B')}</span>
            </button>
            <button type="button" class="pg-hub-tile new" data-launch="memory">
              <span class="pg-tile-ico">🃏</span>
              <span class="pg-tile-name">${tx('记忆卡片', 'Kartu Memori')}</span>
              <span class="pg-tile-sub">${tx('经典翻牌连击', 'Kartu Klasik')}</span>
            </button>
            <button type="button" class="pg-hub-tile new" data-launch="badminton">
              <span class="pg-tile-ico">🏸</span>
              <span class="pg-tile-name">${tx('纯粹羽毛球', 'Bulutangkis')}</span>
              <span class="pg-tile-sub">${tx('2.5D像素 · 3键拉吊', '2.5D Piksel')} · ${pillowNetTag}</span>
            </button>
            <button type="button" class="pg-hub-tile new" data-launch="pillowduel">
              <span class="pg-tile-ico">🥊</span>
              <span class="pg-tile-name">${tx('枕头大乱斗', 'Perang Bantal')}</span>
              <span class="pg-tile-sub">${tx('闪避大招 · 重击CD', 'Lanskap 1v1')} · ${pillowNetTag}</span>
            </button>
            <button type="button" class="pg-hub-tile new" data-launch="fishing">
              <span class="pg-tile-ico">🎣</span>
              <span class="pg-tile-name">${tx('轻松钓鱼', 'Mancing Santai')}</span>
              <span class="pg-tile-sub">${tx('一键上钩 · 8级图鉴', '1-Klik · 40 Ikan')}</span>
            </button>
            <button type="button" class="pg-hub-tile new" data-launch="bombgrid">
              <span class="pg-tile-ico">💣</span>
              <span class="pg-tile-name">${tx('双棋盘埋雷', 'Tebak Bom 2 Papan')}</span>
              <span class="pg-tile-sub">${tx('双 3×3 互埋3雷', '2 Papan 3×3')}</span>
            </button>
          </div>
        </div>

        <div class="pg-hub-sec">
          <div class="pg-hub-sec-title">${PARTY_TEXT.catAction()}</div>
          <div class="pg-hub-grid">
            <button type="button" class="pg-hub-tile new" data-launch="badminton">
              <span class="pg-tile-ico">🏸</span>
              <span class="pg-tile-name">${tx('纯粹羽毛球对战', 'Bulutangkis 1v1')}</span>
              <span class="pg-tile-sub">${tx('3球场 · 5球拍 · 7/11分制', '3 Lapangan · 5 Raket')} · ${pillowNetTag}</span>
            </button>
            <button type="button" class="pg-hub-tile new" data-launch="tongxin">
              <span class="pg-tile-ico">🪢</span>
              <span class="pg-tile-name">${tx('同心闯关', 'Tali Kompak')}</span>
              <span class="pg-tile-sub">${tx('4 关双人绳索合作', '4 Lv Ko-op')} · ${pillowNetTag}</span>
            </button>
            <button type="button" class="pg-hub-tile new" data-launch="pillowduel">
              <span class="pg-tile-ico">🥊</span>
              <span class="pg-tile-name">${tx('枕头大乱斗', 'Perang Bantal')}</span>
              <span class="pg-tile-sub">${tx('横屏 1v1 · 10点配装', 'Lanskap 1v1')} · ${pillowNetTag}</span>
            </button>
            <button type="button" class="pg-hub-tile" data-launch="hideseek">
              <span class="pg-tile-ico">🙈</span>
              <span class="pg-tile-name">${tx('捉迷藏', 'Petak Umpet')}</span>
              <span class="pg-tile-sub">${tx('家具伪装', '全庄园')}</span>
            </button>
            <button type="button" class="pg-hub-tile" data-launch="wordsync">
              <span class="pg-tile-ico">🧠</span>
              <span class="pg-tile-name">${tx('同频 · 心电感应', 'Sinkron Kata')}</span>
              <span class="pg-tile-sub">${tx('词频同频', '思维收敛')}</span>
            </button>
            <button type="button" class="pg-hub-tile new" data-launch="scooter">
              <span class="pg-tile-ico">🛵</span>
              <span class="pg-tile-name">${tx('小摩托冲刺', 'Balap Motor')}</span>
              <span class="pg-tile-sub">${tx('500m 椰林大道', '幽灵镜像 1v1')}</span>
            </button>
            <button type="button" class="pg-hub-tile" data-launch="pictionary">
              <span class="pg-tile-ico">🎨</span>
              <span class="pg-tile-name">${tx('你画我猜', 'Gambar Tebak')}</span>
              <span class="pg-tile-sub">${tx('像素画板', '纯双人')}</span>
            </button>
          </div>
        </div>

        <div class="pg-hub-sec">
          <div class="pg-hub-sec-title">${PARTY_TEXT.catWord()}</div>
          <div class="pg-hub-grid">
            <button type="button" class="pg-hub-tile new" data-launch="wyr">
              <span class="pg-tile-ico">⚡</span>
              <span class="pg-tile-name">${tx('默契二选一', 'Pilih Mana')}</span>
              <span class="pg-tile-sub">${tx('DeepSeek AI 动态 5 题', 'AI DeepSeek · 5 Soal')}</span>
            </button>
          </div>
        </div>

        <div class="pg-hub-sec">
          <div class="pg-hub-sec-title">${PARTY_TEXT.catBoard()}</div>
          <div class="pg-hub-grid">
            <button type="button" class="pg-hub-tile new" data-launch="guesswho">
              <span class="pg-tile-ico">🕵️</span>
              <span class="pg-tile-name">${tx('猜猜我是谁', 'Tebak Siapa?')}</span>
              <span class="pg-tile-sub">${tx('4×6 像素人物', '24 Karakter')}</span>
            </button>
            <button type="button" class="pg-hub-tile new" data-launch="sevenfive">
              <span class="pg-tile-ico">🃏</span>
              <span class="pg-tile-name">${tx('七王五二三', '7-Joker-5-2-3')}</span>
              <span class="pg-tile-sub">${tx('5/10/K 抢100分', 'Poker 100 Poin')}</span>
            </button>
            <button type="button" class="pg-hub-tile new" data-launch="uno">
              <span class="pg-tile-ico">🌈</span>
              <span class="pg-tile-name">${tx('UNO 卡牌', 'UNO 1v1')}</span>
              <span class="pg-tile-sub">${tx('四色变色 · +2/+4', '108 Kartu Klasik')}</span>
            </button>
            <button type="button" class="pg-hub-tile new" data-launch="energyclash">
              <span class="pg-tile-ico">⚡</span>
              <span class="pg-tile-name">${tx('蓄力对波', 'Adu Energi')}</span>
              <span class="pg-tile-sub">${tx('面对面心理博弈', '双盲蓄力破防')}</span>
            </button>
            <button type="button" class="pg-hub-tile new" data-launch="bombgrid">
              <span class="pg-tile-ico">💣</span>
              <span class="pg-tile-name">${tx('九宫格盲埋雷', 'Tebak Bom')}</span>
              <span class="pg-tile-sub">${tx('面对面牌桌 3×3', '3×3 双盲博弈')}</span>
            </button>
            <button type="button" class="pg-hub-tile new" data-launch="memory">
              <span class="pg-tile-ico">🃏</span>
              <span class="pg-tile-name">${tx('面对面翻牌记忆', 'Kartu Memori')}</span>
              <span class="pg-tile-sub">${tx('透视绒布牌桌', '纯图连击')}</span>
            </button>
            <button type="button" class="pg-hub-tile" data-launch="snakes">
              <span class="pg-tile-ico">🎲</span>
              <span class="pg-tile-name">${tx('蛇梯棋', 'Ular Tangga')}</span>
              <span class="pg-tile-sub">${tx('掷骰攀梯', '6×6 / 8×8')}</span>
            </button>
            <button type="button" class="pg-hub-tile" data-launch="gomoku">
              <span class="pg-tile-ico">⚫</span>
              <span class="pg-tile-name">${tx('五子棋', 'Gomoku')}</span>
              <span class="pg-tile-sub">${tx('黑白对弈', '15×15')}</span>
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
        if (
          target === 'snakes' ||
          target === 'gobblet' ||
          target === 'wyr' ||
          target === 'sate' ||
          target === 'wordchain' ||
          target === 'bombgrid' ||
          target === 'scooter' ||
          target === 'energyclash' ||
          target === 'pillowduel' ||
          target === 'badminton' ||
          target === 'tongxin' ||
          target === 'lantern' ||
          target === 'lanternWalk' ||
          target === 'guesswho' ||
          target === 'sevenfive' ||
          target === 'uno'
        ) {
          this.openGame(target);
        } else if (target === 'gomoku' || target === 'pictionary' || target === 'memory') {
          this.hooks.onOpenClassicMiniGame(target);
        } else if (target === 'hideseek') {
          this.hooks.onOpenHideSeek();
        } else if (target === 'wordsync') {
          this.hooks.onOpenWordSync();
        } else if (target === 'mastermind') {
          this.hooks.onOpenMastermind?.();
        } else if (target === 'fishing') {
          this.hooks.onOpenFishing?.();
        }
      });
    });
  }
}
