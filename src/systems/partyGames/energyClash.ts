import { PARTY_TEXT, tx } from '../../i18n';
import type { EmoteId } from '../../types';
import { TabletopBackdropCanvas, type PartnerMood } from '../../ui/tabletopBackdrop';
import type { EnergyClashAction, PartyGameHooks, PartyGameMsg, PartySlot } from './types';

type ClashPhase = 'choosing' | 'revealing' | 'finished';

type ClashOutcomeKind =
  | 'peace_charge'
  | 'peace_defend'
  | 'block'
  | 'clash'
  | 'interrupt'
  | 'guard_break'
  | 'overwhelm';

interface RoundResolution {
  outcome: ClashOutcomeKind;
  damagedSlot: PartySlot | null;
  blockerSlot: PartySlot | null;
  nextHp: { host: number; guest: number };
  nextEnergy: { host: number; guest: number };
}

const MAX_HP = 3;
const MAX_ENERGY = 4;

const ACTION_COST: Record<EnergyClashAction, number> = {
  charge: 0,
  defend: 0,
  light: 1,
  heavy: 2,
};

const ACTION_ICON: Record<EnergyClashAction, string> = {
  charge: '⚡',
  defend: '🛡️',
  light: '✊',
  heavy: '💥',
};

function getActionLabel(action: EnergyClashAction): string {
  switch (action) {
    case 'charge':
      return PARTY_TEXT.ecActCharge();
    case 'defend':
      return PARTY_TEXT.ecActDefend();
    case 'light':
      return PARTY_TEXT.ecActLight();
    case 'heavy':
      return PARTY_TEXT.ecActHeavy();
  }
}

/**
 * Pure deterministic round resolver so host and guest always compute identical results.
 */
function resolveEnergyClashRound(
  hostAct: EnergyClashAction,
  guestAct: EnergyClashAction,
  hp: { host: number; guest: number },
  energy: { host: number; guest: number }
): RoundResolution {
  const nextHp = { host: hp.host, guest: hp.guest };
  const nextEnergy = {
    host: Math.max(0, energy.host - ACTION_COST[hostAct]),
    guest: Math.max(0, energy.guest - ACTION_COST[guestAct]),
  };

  let outcome: ClashOutcomeKind = 'peace_defend';
  let damagedSlot: PartySlot | null = null;
  let blockerSlot: PartySlot | null = null;

  if (hostAct === 'charge' && guestAct === 'charge') {
    nextEnergy.host = Math.min(MAX_ENERGY, nextEnergy.host + 1);
    nextEnergy.guest = Math.min(MAX_ENERGY, nextEnergy.guest + 1);
    outcome = 'peace_charge';
  } else if (hostAct === 'defend' && guestAct === 'defend') {
    outcome = 'peace_defend';
  } else if (hostAct === 'charge' && guestAct === 'defend') {
    nextEnergy.host = Math.min(MAX_ENERGY, nextEnergy.host + 1);
    outcome = 'peace_charge';
  } else if (hostAct === 'defend' && guestAct === 'charge') {
    nextEnergy.guest = Math.min(MAX_ENERGY, nextEnergy.guest + 1);
    outcome = 'peace_charge';
  } else if (hostAct === 'defend' && guestAct === 'light') {
    outcome = 'block';
    blockerSlot = 'host';
  } else if (hostAct === 'light' && guestAct === 'defend') {
    outcome = 'block';
    blockerSlot = 'guest';
  } else if ((hostAct === 'light' && guestAct === 'light') || (hostAct === 'heavy' && guestAct === 'heavy')) {
    outcome = 'clash';
  } else if (hostAct === 'charge' && (guestAct === 'light' || guestAct === 'heavy')) {
    // Charging player is interrupted: takes 1 dmg, gains 0 energy
    nextHp.host = Math.max(0, nextHp.host - 1);
    damagedSlot = 'host';
    outcome = guestAct === 'heavy' ? 'guard_break' : 'interrupt';
  } else if (guestAct === 'charge' && (hostAct === 'light' || hostAct === 'heavy')) {
    nextHp.guest = Math.max(0, nextHp.guest - 1);
    damagedSlot = 'guest';
    outcome = hostAct === 'heavy' ? 'guard_break' : 'interrupt';
  } else if (hostAct === 'defend' && guestAct === 'heavy') {
    nextHp.host = Math.max(0, nextHp.host - 1);
    damagedSlot = 'host';
    outcome = 'guard_break';
  } else if (guestAct === 'defend' && hostAct === 'heavy') {
    nextHp.guest = Math.max(0, nextHp.guest - 1);
    damagedSlot = 'guest';
    outcome = 'guard_break';
  } else if (hostAct === 'light' && guestAct === 'heavy') {
    nextHp.host = Math.max(0, nextHp.host - 1);
    damagedSlot = 'host';
    outcome = 'overwhelm';
  } else if (guestAct === 'light' && hostAct === 'heavy') {
    nextHp.guest = Math.max(0, nextHp.guest - 1);
    damagedSlot = 'guest';
    outcome = 'overwhelm';
  }

  return { outcome, damagedSlot, blockerSlot, nextHp, nextEnergy };
}

export class EnergyClashGame {
  private hooks: PartyGameHooks;
  private overlay: HTMLDivElement;
  private backdropCanvas: HTMLCanvasElement;
  private backdrop: TabletopBackdropCanvas | null = null;

  private titleEl: HTMLDivElement;
  private hudSelfEl: HTMLDivElement;
  private hudOppEl: HTMLDivElement;
  private exitBtn: HTMLButtonElement;

  private roundBannerEl: HTMLDivElement;
  private tableWrap: HTMLDivElement;
  private duelStageEl: HTMLDivElement;
  private winBannerEl: HTMLDivElement;
  private actionBarEl: HTMLDivElement;
  private bottomStatusEl: HTMLDivElement;

  private isOpen = false;
  private gameId = '';
  private phase: ClashPhase = 'choosing';
  private round = 1;
  private hp: { host: number; guest: number } = { host: MAX_HP, guest: MAX_HP };
  private energy: { host: number; guest: number } = { host: 0, guest: 0 };

  /** Strictly local secret choice — NEVER broadcast before both players are ready! */
  private myPendingAction: EnergyClashAction | null = null;
  private revealedSentRound = 0;
  private readyState: { host: boolean; guest: boolean } = { host: false, guest: false };
  private revealedActions: { host: EnergyClashAction | null; guest: EnergyClashAction | null } = {
    host: null,
    guest: null,
  };
  private lastResolution: {
    round: number;
    hostAct: EnergyClashAction;
    guestAct: EnergyClashAction;
    res: RoundResolution;
  } | null = null;
  private winner: PartySlot | 'draw' | null = null;

  private aiTimer: number | null = null;
  private nextRoundTimer: number | null = null;
  private revealFallbackTimer: number | null = null;

  constructor(hooks: PartyGameHooks) {
    this.hooks = hooks;

    this.overlay = document.createElement('div');
    this.overlay.id = 'energyclash-tabletop-overlay';
    this.overlay.className = 'tabletop-fp-overlay hidden';
    this.overlay.innerHTML = `
      <div class="tabletop-fp-top ec-top-bar">
        <div class="tabletop-fp-title" id="ec-tt-title">${PARTY_TEXT.ecTitle()}</div>
        <div class="ec-hud-strip">
          <div class="ec-stat-pill self" id="ec-hud-self"></div>
          <span class="bg-hp-vs">VS</span>
          <div class="ec-stat-pill opp" id="ec-hud-opp"></div>
        </div>
        <div class="tabletop-fp-controls">
          <button type="button" class="btn-primary tabletop-btn" id="ec-exit-btn">${PARTY_TEXT.exitTabletop()}</button>
        </div>
      </div>

      <div class="tabletop-partner-stage ec-partner-stage">
        <canvas id="ec-tt-backdrop"></canvas>
      </div>

      <div class="tabletop-velvet-stage ec-velvet-stage">
        <div class="bg-phase-banner ec-round-banner" id="ec-round-banner"></div>
        <div class="tabletop-velvet-mat ec-velvet-mat" id="ec-tt-wrap">
          <div class="ec-duel-stage" id="ec-duel-stage"></div>
          <div class="tabletop-win-banner hidden" id="ec-win-banner"></div>
        </div>
        <div class="ec-action-bar" id="ec-action-bar"></div>
      </div>

      <div class="tabletop-fp-bottom ec-bottom-bar">
        <div class="tabletop-emotes">
          <button type="button" class="emote-btn" data-ec-emote="heart" title="爱心">❤️</button>
          <button type="button" class="emote-btn" data-ec-emote="happy" title="开心">😊</button>
          <button type="button" class="emote-btn" data-ec-emote="coffee" title="干杯">☕</button>
          <button type="button" class="emote-btn" data-ec-emote="music" title="哼歌">🎵</button>
        </div>
        <div class="tabletop-bottom-status" id="ec-bottom-status"></div>
      </div>
    `;

    this.backdropCanvas = this.overlay.querySelector('#ec-tt-backdrop') as HTMLCanvasElement;
    this.titleEl = this.overlay.querySelector('#ec-tt-title') as HTMLDivElement;
    this.hudSelfEl = this.overlay.querySelector('#ec-hud-self') as HTMLDivElement;
    this.hudOppEl = this.overlay.querySelector('#ec-hud-opp') as HTMLDivElement;
    this.exitBtn = this.overlay.querySelector('#ec-exit-btn') as HTMLButtonElement;
    this.roundBannerEl = this.overlay.querySelector('#ec-round-banner') as HTMLDivElement;
    this.tableWrap = this.overlay.querySelector('#ec-tt-wrap') as HTMLDivElement;
    this.duelStageEl = this.overlay.querySelector('#ec-duel-stage') as HTMLDivElement;
    this.winBannerEl = this.overlay.querySelector('#ec-win-banner') as HTMLDivElement;
    this.actionBarEl = this.overlay.querySelector('#ec-action-bar') as HTMLDivElement;
    this.bottomStatusEl = this.overlay.querySelector('#ec-bottom-status') as HTMLDivElement;

    if (
      hooks.getLocalPlayer &&
      hooks.getRemotePlayer &&
      hooks.getWorld &&
      hooks.getPreviewSpriteCanvas
    ) {
      this.backdrop = new TabletopBackdropCanvas(this.backdropCanvas, {
        getLocalPlayer: () => hooks.getLocalPlayer!(),
        getRemotePlayer: () => hooks.getRemotePlayer!(),
        getWorld: () => hooks.getWorld!(),
        getPreviewSpriteCanvas: (c, cs, p) => hooks.getPreviewSpriteCanvas!(c, cs, p),
      });
    }

    this.exitBtn.addEventListener('click', () => this.close());

    this.overlay.querySelectorAll<HTMLButtonElement>('[data-ec-emote]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const em = btn.dataset.ecEmote as EmoteId;
        this.hooks.onEmote?.(em);
        this.backdrop?.spawnEmoteHeart();
      });
    });

    document.body.appendChild(this.overlay);
  }

  public get openState(): boolean {
    return this.isOpen;
  }

  public isActiveMatch(): boolean {
    return this.isOpen && this.phase !== 'finished';
  }

  private getMySlot(): PartySlot {
    return this.hooks.getRole() === 'guest' ? 'guest' : 'host';
  }

  private getOppSlot(): PartySlot {
    return this.getMySlot() === 'host' ? 'guest' : 'host';
  }

  private isOnline(): boolean {
    return this.hooks.isSessionLive() && this.hooks.getRole() !== 'solo';
  }

  private clearTimers(): void {
    if (this.aiTimer !== null) {
      clearTimeout(this.aiTimer);
      this.aiTimer = null;
    }
    if (this.nextRoundTimer !== null) {
      clearTimeout(this.nextRoundTimer);
      this.nextRoundTimer = null;
    }
    if (this.revealFallbackTimer !== null) {
      clearTimeout(this.revealFallbackTimer);
      this.revealFallbackTimer = null;
    }
  }

  private clearTransientFx(): void {
    this.tableWrap.classList.remove('ec-shake-hard', 'ec-glow-charge', 'ec-glow-block', 'ec-glow-clash');
    this.tableWrap.querySelectorAll('.ec-fx-particle, .ec-fx-ring').forEach((el) => el.remove());
  }

  public open(): void {
    const firstOpen = !this.isOpen;
    this.isOpen = true;
    this.overlay.classList.remove('hidden');
    this.backdrop?.start();
    if (firstOpen && !this.gameId) {
      this.startNewMatch(true);
    } else {
      this.render();
    }
  }

  public close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.overlay.classList.add('hidden');
    this.backdrop?.stop();
    this.clearTimers();
    this.clearTransientFx();
    if (this.isOnline() && this.gameId) {
      this.hooks.sendPacket({
        game: 'energyclash',
        k: 'exit',
        gameId: this.gameId,
        byName: this.hooks.getLocalName(),
      });
    }
    this.gameId = '';
  }

  public refreshConnectionState(): void {
    if (this.isOpen) this.render();
  }

  public refreshLanguage(): void {
    this.titleEl.textContent = PARTY_TEXT.ecTitle();
    this.exitBtn.textContent = PARTY_TEXT.exitTabletop();
    if (this.isOpen) this.render();
  }

  public resyncOnReconnect(): void {
    if (!this.isOpen || !this.isOnline() || !this.gameId || this.phase === 'finished') return;
    const mySlot = this.getMySlot();
    if (this.readyState[mySlot]) {
      this.hooks.sendPacket({
        game: 'energyclash',
        k: 'ready',
        gameId: this.gameId,
        round: this.round,
        slot: mySlot,
        senderName: this.hooks.getLocalName(),
      });
    }
    if (this.readyState.host && this.readyState.guest && this.myPendingAction) {
      this.hooks.sendPacket({
        game: 'energyclash',
        k: 'reveal',
        gameId: this.gameId,
        round: this.round,
        slot: mySlot,
        action: this.myPendingAction,
        senderName: this.hooks.getLocalName(),
      });
    }
    this.hooks.sendPacket({
      game: 'energyclash',
      k: 'sync_req',
      gameId: this.gameId,
      round: this.round,
      slot: mySlot,
    });
  }

  private startNewMatch(broadcast: boolean): void {
    this.clearTimers();
    this.clearTransientFx();
    this.gameId = `ec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    this.phase = 'choosing';
    this.round = 1;
    this.hp = { host: MAX_HP, guest: MAX_HP };
    this.energy = { host: 0, guest: 0 };
    this.myPendingAction = null;
    this.revealedSentRound = 0;
    this.readyState = { host: false, guest: false };
    this.revealedActions = { host: null, guest: null };
    this.lastResolution = null;
    this.winner = null;

    if (this.isOnline() && broadcast) {
      this.hooks.sendPacket({
        game: 'energyclash',
        k: 'start',
        gameId: this.gameId,
        starterName: this.hooks.getLocalName(),
      });
    }

    this.hooks.onPlayPop(620);
    this.backdrop?.triggerReaction('happy', tx('⚡ 蓄力对波开战！', '⚡ Adu Energi dimulai!'), 1800);
    this.render();
  }

  private handleChooseAction(action: EnergyClashAction): void {
    if (this.phase !== 'choosing') return;
    const mySlot = this.getMySlot();
    if (this.readyState[mySlot]) return;

    const cost = ACTION_COST[action];
    if (this.energy[mySlot] < cost) {
      this.hooks.onToast(PARTY_TEXT.ecNeedEnergy(cost));
      this.hooks.onPlayLowThud();
      return;
    }

    // Store strictly locally; NEVER transmit move before both sides are ready
    this.myPendingAction = action;
    this.readyState[mySlot] = true;
    this.hooks.onPlayPop(680);

    if (!this.isOnline()) {
      this.render();
      this.scheduleSoloAiPick();
      return;
    }

    // Broadcast ONLY ready status (no action field!)
    this.hooks.sendPacket({
      game: 'energyclash',
      k: 'ready',
      gameId: this.gameId,
      round: this.round,
      slot: mySlot,
      senderName: this.hooks.getLocalName(),
    });

    if (this.readyState.host && this.readyState.guest) {
      this.broadcastRevealIfReady();
    }
    this.render();
  }

  private broadcastRevealIfReady(): void {
    if (!this.isOnline() || this.phase !== 'choosing') return;
    const mySlot = this.getMySlot();
    if (!this.readyState.host || !this.readyState.guest) return;
    if (!this.myPendingAction) return;
    if (this.revealedSentRound === this.round) return;

    this.revealedSentRound = this.round;
    this.revealedActions[mySlot] = this.myPendingAction;

    this.hooks.sendPacket({
      game: 'energyclash',
      k: 'reveal',
      gameId: this.gameId,
      round: this.round,
      slot: mySlot,
      action: this.myPendingAction,
      senderName: this.hooks.getLocalName(),
    });

    if (this.revealedActions.host && this.revealedActions.guest) {
      this.executeRoundReveal(this.revealedActions.host, this.revealedActions.guest);
    } else {
      // Safety resend if peer's reveal packet is delayed
      if (this.revealFallbackTimer !== null) clearTimeout(this.revealFallbackTimer);
      this.revealFallbackTimer = window.setTimeout(() => {
        this.revealFallbackTimer = null;
        if (this.phase === 'choosing' && this.readyState.host && this.readyState.guest && this.myPendingAction) {
          this.hooks.sendPacket({
            game: 'energyclash',
            k: 'sync_req',
            gameId: this.gameId,
            round: this.round,
            slot: mySlot,
          });
        }
      }, 2600);
    }
  }

  private scheduleSoloAiPick(): void {
    if (this.aiTimer !== null) clearTimeout(this.aiTimer);
    this.aiTimer = window.setTimeout(() => {
      this.aiTimer = null;
      if (this.phase !== 'choosing' || !this.myPendingAction) return;
      const aiAction = this.pickSmartAiAction();
      this.readyState.guest = true;
      this.revealedActions.host = this.myPendingAction;
      this.revealedActions.guest = aiAction;
      this.executeRoundReveal(this.myPendingAction, aiAction);
    }, 360);
  }

  private pickSmartAiAction(): EnergyClashAction {
    const aiE = this.energy.guest;
    const plE = this.energy.host;
    const pool: EnergyClashAction[] = [];

    if (aiE === 0 && plE === 0) {
      // Both have 0 energy: charge almost always, occasional playful defend
      return Math.random() < 0.88 ? 'charge' : 'defend';
    }
    if (aiE < MAX_ENERGY) {
      pool.push('charge', 'charge');
      if (plE === 0) pool.push('charge', 'charge');
    }
    if (plE >= 1) {
      pool.push('defend', 'defend');
    }
    if (aiE >= 1) {
      pool.push('light', 'light');
      if (plE === 0) pool.push('light');
    }
    if (aiE >= 2) {
      pool.push('heavy', 'heavy', 'heavy');
    }
    if (pool.length === 0) return 'charge';
    return pool[Math.floor(Math.random() * pool.length)];
  }

  private executeRoundReveal(hostAct: EnergyClashAction, guestAct: EnergyClashAction): void {
    if (this.phase !== 'choosing') return;
    if (this.revealFallbackTimer !== null) {
      clearTimeout(this.revealFallbackTimer);
      this.revealFallbackTimer = null;
    }

    const res = resolveEnergyClashRound(hostAct, guestAct, this.hp, this.energy);
    this.hp = res.nextHp;
    this.energy = res.nextEnergy;
    this.phase = 'revealing';
    this.lastResolution = { round: this.round, hostAct, guestAct, res };

    const mySlot = this.getMySlot();
    const oppSlot = this.getOppSlot();
    const oppAct = oppSlot === 'host' ? hostAct : guestAct;

    // Play matched Web Audio SFX
    this.playOutcomeSfx(res.outcome);

    // Trigger partner pixel avatar reaction bubble
    const { mood, bubble } = this.getPartnerReaction(oppAct, oppSlot, res);
    this.backdrop?.triggerReaction(mood, bubble, 2200);

    this.render();
    this.spawnOutcomeParticles(res.outcome);

    if (this.nextRoundTimer !== null) clearTimeout(this.nextRoundTimer);
    this.nextRoundTimer = window.setTimeout(() => {
      this.nextRoundTimer = null;
      if (!this.isOpen) return;
      if (this.hp.host <= 0 || this.hp.guest <= 0) {
        this.finishMatch();
        return;
      }
      this.round += 1;
      this.phase = 'choosing';
      this.myPendingAction = null;
      this.readyState = { host: false, guest: false };
      this.revealedActions = { host: null, guest: null };
      this.clearTransientFx();
      this.render();
    }, 1750);
  }

  private playOutcomeSfx(outcome: ClashOutcomeKind): void {
    switch (outcome) {
      case 'peace_charge':
        if (this.hooks.onPlayEnergyCharge) this.hooks.onPlayEnergyCharge();
        else this.hooks.onPlayPop(640);
        break;
      case 'peace_defend':
        this.hooks.onPlayPop(520);
        break;
      case 'block':
        if (this.hooks.onPlayEnergyBlock) this.hooks.onPlayEnergyBlock();
        else this.hooks.onPlayPop(760);
        break;
      case 'clash':
        if (this.hooks.onPlayEnergyPunch) this.hooks.onPlayEnergyPunch();
        if (this.hooks.onPlayEnergyBlock) this.hooks.onPlayEnergyBlock();
        break;
      case 'interrupt':
        if (this.hooks.onPlayEnergyPunch) this.hooks.onPlayEnergyPunch();
        else this.hooks.onPlayLowThud();
        break;
      case 'guard_break':
      case 'overwhelm':
        if (this.hooks.onPlayEnergyBreak) this.hooks.onPlayEnergyBreak();
        else this.hooks.onPlayLowThud();
        break;
    }
  }

  private getPartnerReaction(
    oppAct: EnergyClashAction,
    oppSlot: PartySlot,
    res: RoundResolution
  ): { mood: PartnerMood; bubble: string } {
    if (res.damagedSlot === oppSlot) {
      return {
        mood: 'shock',
        bubble:
          res.outcome === 'guard_break' || res.outcome === 'overwhelm'
            ? PARTY_TEXT.ecBubbleBroken()
            : PARTY_TEXT.ecBubbleHit(),
      };
    }
    if (res.outcome === 'block' && res.blockerSlot === oppSlot) {
      return { mood: 'smirk', bubble: PARTY_TEXT.ecBubbleBlock() };
    }
    if (res.outcome === 'clash') {
      return { mood: 'happy', bubble: PARTY_TEXT.ecBubbleClash() };
    }
    if (oppAct === 'heavy') {
      return { mood: 'smirk', bubble: PARTY_TEXT.ecBubbleHeavy() };
    }
    if (oppAct === 'light') {
      return { mood: 'smirk', bubble: PARTY_TEXT.ecBubbleLight() };
    }
    if (oppAct === 'charge') {
      return { mood: 'happy', bubble: PARTY_TEXT.ecBubbleCharge() };
    }
    return { mood: 'idle', bubble: PARTY_TEXT.ecBubbleBlock() };
  }

  private spawnOutcomeParticles(outcome: ClashOutcomeKind): void {
    this.clearTransientFx();
    const wrapRect = this.tableWrap.getBoundingClientRect();
    const cx = wrapRect.width * 0.5;
    const cy = wrapRect.height * 0.5;

    if (outcome === 'guard_break' || outcome === 'overwhelm' || outcome === 'interrupt') {
      this.tableWrap.classList.add('ec-shake-hard');
      window.setTimeout(() => this.tableWrap.classList.remove('ec-shake-hard'), 460);
    } else if (outcome === 'peace_charge') {
      this.tableWrap.classList.add('ec-glow-charge');
      window.setTimeout(() => this.tableWrap.classList.remove('ec-glow-charge'), 900);
    } else if (outcome === 'block') {
      this.tableWrap.classList.add('ec-glow-block');
      window.setTimeout(() => this.tableWrap.classList.remove('ec-glow-block'), 850);
    } else if (outcome === 'clash') {
      this.tableWrap.classList.add('ec-glow-clash');
      window.setTimeout(() => this.tableWrap.classList.remove('ec-glow-clash'), 900);
    }

    // Shockwave ring
    if (outcome === 'clash' || outcome === 'block' || outcome === 'guard_break' || outcome === 'overwhelm') {
      const ring = document.createElement('span');
      ring.className = `ec-fx-ring ec-ring-${outcome}`;
      ring.style.left = `${cx}px`;
      ring.style.top = `${cy}px`;
      this.tableWrap.appendChild(ring);
      window.setTimeout(() => ring.remove(), 680);
    }

    const paletteByOutcome: Record<ClashOutcomeKind, string[]> = {
      peace_charge: ['#ffe27a', '#7ef29a', '#fff4b8'],
      peace_defend: ['#a8d8ff', '#e0f4ff'],
      block: ['#66e0ff', '#ffe27a', '#ffffff'],
      clash: ['#ffbe3d', '#6be8ff', '#ffffff', '#ff7b54'],
      interrupt: ['#ff8b4d', '#ffd166', '#ff595e'],
      guard_break: ['#ff3b30', '#ff9500', '#ffe066', '#ff6b6b'],
      overwhelm: ['#ff4d4f', '#ffa940', '#fff066'],
    };

    const colors = paletteByOutcome[outcome];
    const count = outcome === 'peace_defend' ? 8 : outcome === 'peace_charge' ? 14 : 22;
    for (let i = 0; i < count; i++) {
      const p = document.createElement('span');
      p.className = `ec-fx-particle${outcome === 'peace_charge' ? ' rise' : ''}`;
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.28;
      const dist = outcome === 'peace_charge' ? 32 + Math.random() * 44 : 44 + Math.random() * 76;
      const dx = outcome === 'peace_charge' ? (Math.random() - 0.5) * 90 : Math.cos(angle) * dist;
      const dy = outcome === 'peace_charge' ? -(36 + Math.random() * 54) : Math.sin(angle) * dist;
      p.style.left = `${cx}px`;
      p.style.top = `${cy}px`;
      p.style.setProperty('--dx', `${Math.round(dx)}px`);
      p.style.setProperty('--dy', `${Math.round(dy)}px`);
      p.style.background = colors[i % colors.length];
      this.tableWrap.appendChild(p);
      window.setTimeout(() => p.remove(), 760);
    }
  }

  private finishMatch(): void {
    this.clearTimers();
    this.phase = 'finished';
    if (this.hp.host > this.hp.guest) {
      this.winner = 'host';
    } else if (this.hp.guest > this.hp.host) {
      this.winner = 'guest';
    } else {
      this.winner = 'draw';
    }

    const mySlot = this.getMySlot();
    if (this.winner === mySlot) {
      this.hooks.onPlayCelebration();
      this.hooks.onCelebrationBurst();
      this.backdrop?.triggerReaction('shock', tx('😵 太强了！再来一局！', '😵 Hebat banget! Main lagi!'), 4200);
      this.hooks.onSystemChat(`⚡ ${this.hooks.getLocalName()} 在「蓄力对波」中赢得心理博弈胜利！`, true);
    } else if (this.winner === 'draw') {
      this.hooks.onPlayPop(640);
      this.backdrop?.triggerReaction('happy', tx('🤝 势均力敌！', '🤝 Seri! Sama kuat!'), 4200);
    } else {
      this.hooks.onPlayLowThud();
      this.backdrop?.triggerReaction('smirk', tx('🏆 哈哈猜透你啦！', '🏆 Haha, ketebak deh!'), 4200);
    }

    this.render();
  }

  public handleMessage(msg: Extract<PartyGameMsg, { game: 'energyclash' }>): void {
    const mySlot = this.getMySlot();
    switch (msg.k) {
      case 'start': {
        this.clearTimers();
        this.clearTransientFx();
        this.gameId = msg.gameId;
        this.phase = 'choosing';
        this.round = 1;
        this.hp = { host: MAX_HP, guest: MAX_HP };
        this.energy = { host: 0, guest: 0 };
        this.myPendingAction = null;
        this.revealedSentRound = 0;
        this.readyState = { host: false, guest: false };
        this.revealedActions = { host: null, guest: null };
        this.lastResolution = null;
        this.winner = null;

        if (!this.isOpen) {
          this.isOpen = true;
          this.overlay.classList.remove('hidden');
          this.backdrop?.start();
        }
        this.hooks.onPlayPop(660);
        this.hooks.onToast(
          tx(
            `⚡ ${msg.starterName} 发起了「蓄力对波」，快选择你的秘密招式！`,
            `⚡ ${msg.starterName} memulai Adu Energi! Pilih jurus rahasiamu!`
          )
        );
        this.render();
        break;
      }
      case 'ready': {
        if (msg.gameId !== this.gameId || msg.round !== this.round || this.phase !== 'choosing') return;
        this.readyState[msg.slot] = true;
        if (msg.slot !== mySlot) {
          this.hooks.onPlayPop(620);
          this.backdrop?.triggerReaction('happy', PARTY_TEXT.ecBubbleReady(), 1800);
        }
        if (this.readyState.host && this.readyState.guest) {
          this.broadcastRevealIfReady();
        }
        this.render();
        break;
      }
      case 'reveal': {
        if (msg.gameId !== this.gameId || msg.round !== this.round) return;
        this.readyState[msg.slot] = true;
        this.revealedActions[msg.slot] = msg.action;
        if (this.myPendingAction && this.revealedSentRound !== this.round && this.readyState.host && this.readyState.guest) {
          this.broadcastRevealIfReady();
        }
        if (this.phase === 'choosing' && this.revealedActions.host && this.revealedActions.guest) {
          this.executeRoundReveal(this.revealedActions.host, this.revealedActions.guest);
        }
        break;
      }
      case 'sync_req': {
        if (msg.gameId !== this.gameId || msg.round !== this.round || this.phase === 'finished') return;
        if (this.readyState[mySlot]) {
          this.hooks.sendPacket({
            game: 'energyclash',
            k: 'ready',
            gameId: this.gameId,
            round: this.round,
            slot: mySlot,
            senderName: this.hooks.getLocalName(),
          });
        }
        if (this.readyState.host && this.readyState.guest && this.myPendingAction) {
          this.hooks.sendPacket({
            game: 'energyclash',
            k: 'reveal',
            gameId: this.gameId,
            round: this.round,
            slot: mySlot,
            action: this.myPendingAction,
            senderName: this.hooks.getLocalName(),
          });
        }
        break;
      }
      case 'exit': {
        if (msg.gameId && msg.gameId !== this.gameId) return;
        this.hooks.onToast(tx(`⚡ ${msg.byName} 离开了蓄力对波牌桌`, `⚡ ${msg.byName} keluar dari meja Adu Energi`));
        break;
      }
    }
  }

  private formatHearts(count: number): string {
    return '❤️'.repeat(Math.max(0, count)) + '🖤'.repeat(Math.max(0, MAX_HP - count));
  }

  private formatEnergy(count: number): string {
    const filled = Math.max(0, Math.min(MAX_ENERGY, count));
    return '⚡'.repeat(filled) + '○'.repeat(MAX_ENERGY - filled);
  }

  private formatOutcomeBanner(res: RoundResolution, myName: string, oppName: string): string {
    const mySlot = this.getMySlot();
    const victimName = res.damagedSlot === mySlot ? myName : oppName;
    const blockerName = res.blockerSlot === mySlot ? myName : oppName;
    switch (res.outcome) {
      case 'peace_charge':
        return PARTY_TEXT.ecResPeaceCharge();
      case 'peace_defend':
        return PARTY_TEXT.ecResPeaceDefend();
      case 'block':
        return PARTY_TEXT.ecResBlock(blockerName);
      case 'clash':
        return PARTY_TEXT.ecResClash();
      case 'interrupt':
        return PARTY_TEXT.ecResInterrupt(victimName);
      case 'guard_break':
        return PARTY_TEXT.ecResGuardBreak(victimName);
      case 'overwhelm':
        return PARTY_TEXT.ecResOverwhelm(victimName);
    }
  }

  private render(): void {
    if (!this.isOpen) return;
    const mySlot = this.getMySlot();
    const oppSlot = this.getOppSlot();
    const myName = this.hooks.getLocalName();
    const oppName = this.isOnline() ? this.hooks.getPartnerName() : PARTY_TEXT.memPracticePartner();

    // Top compact HP + Energy pills
    this.hudSelfEl.innerHTML = `
      <span class="ec-stat-name">${myName.slice(0, 6)}</span>
      <span class="ec-stat-hearts">${this.formatHearts(this.hp[mySlot])}</span>
      <span class="ec-stat-energy">${this.formatEnergy(this.energy[mySlot])}</span>
    `;
    this.hudOppEl.innerHTML = `
      <span class="ec-stat-name">${oppName.slice(0, 6)}</span>
      <span class="ec-stat-hearts">${this.formatHearts(this.hp[oppSlot])}</span>
      <span class="ec-stat-energy">${this.formatEnergy(this.energy[oppSlot])}</span>
    `;

    // Partner backdrop base status
    if (this.phase === 'choosing') {
      if (this.readyState[oppSlot]) {
        this.backdrop?.setBaseStatus('happy', PARTY_TEXT.ecBubbleReady());
      } else {
        this.backdrop?.setBaseStatus('thinking', PARTY_TEXT.ecBubbleThink());
      }
    }

    // Round banner
    if (this.phase === 'choosing') {
      const hint = this.readyState[mySlot] ? PARTY_TEXT.ecWaitOppPrompt() : PARTY_TEXT.ecPickPrompt();
      this.roundBannerEl.innerHTML = `<strong>${PARTY_TEXT.ecRound(this.round)}</strong> · ${hint}`;
    } else if (this.phase === 'revealing' && this.lastResolution) {
      this.roundBannerEl.innerHTML = `<strong>${PARTY_TEXT.ecRound(this.round)}</strong> · ${this.formatOutcomeBanner(
        this.lastResolution.res,
        myName,
        oppName
      )}`;
    } else {
      this.roundBannerEl.innerHTML = `<strong>${PARTY_TEXT.bombPhaseEnd()}</strong> · ${PARTY_TEXT.ecRound(this.round)}`;
    }

    // Center Duel Stage
    if (this.phase === 'revealing' && this.lastResolution) {
      const myAct = mySlot === 'host' ? this.lastResolution.hostAct : this.lastResolution.guestAct;
      const oppAct = oppSlot === 'host' ? this.lastResolution.hostAct : this.lastResolution.guestAct;
      const outcome = this.lastResolution.res.outcome;
      const myHit = this.lastResolution.res.damagedSlot === mySlot;
      const oppHit = this.lastResolution.res.damagedSlot === oppSlot;
      const clashCenterIcon =
        outcome === 'block'
          ? '🛡️'
          : outcome === 'clash'
            ? '⚡'
            : outcome === 'peace_charge'
              ? '✨'
              : outcome === 'peace_defend'
                ? '🤝'
                : '💥';

      this.duelStageEl.innerHTML = `
        <div class="ec-duel-slot opp revealing${oppHit ? ' damaged' : ''}">
          <div class="ec-orb ec-orb-${oppAct} fly-opp">
            <span class="ec-orb-icon">${ACTION_ICON[oppAct]}</span>
            <span class="ec-orb-label">${getActionLabel(oppAct)}</span>
          </div>
        </div>
        <div class="ec-clash-core impact-${outcome}">
          <span class="ec-core-burst">${clashCenterIcon}</span>
        </div>
        <div class="ec-duel-slot self revealing${myHit ? ' damaged' : ''}">
          <div class="ec-orb ec-orb-${myAct} fly-self">
            <span class="ec-orb-icon">${ACTION_ICON[myAct]}</span>
            <span class="ec-orb-label">${getActionLabel(myAct)}</span>
          </div>
        </div>
      `;
    } else {
      const oppReady = this.readyState[oppSlot];
      const myReady = this.readyState[mySlot];
      const oppBadge = oppReady
        ? `<div class="ec-ready-chip ready">${PARTY_TEXT.ecReadyTag()}</div>`
        : `<div class="ec-ready-chip thinking">${PARTY_TEXT.ecThinkingTag()}</div>`;
      const myBadge =
        myReady && this.myPendingAction
          ? `<div class="ec-ready-chip self-locked">${ACTION_ICON[this.myPendingAction]} ${getActionLabel(this.myPendingAction)} · ${PARTY_TEXT.ecReadyTag()}</div>`
          : `<div class="ec-ready-chip waiting">❓ ${tx('待出招', 'Menunggu')}</div>`;

      this.duelStageEl.innerHTML = `
        <div class="ec-duel-slot opp">${oppBadge}</div>
        <div class="ec-clash-core idle">
          <span class="ec-vs-badge">VS</span>
        </div>
        <div class="ec-duel-slot self">${myBadge}</div>
      `;
    }

    // Bottom 4 Large Action Buttons
    const myEnergy = this.energy[mySlot];
    const lockedAll = this.phase !== 'choosing' || this.readyState[mySlot];
    const actions: Array<{ id: EnergyClashAction; icon: string; name: string; sub: string; cost: number }> = [
      { id: 'charge', icon: '⚡', name: PARTY_TEXT.ecActCharge(), sub: PARTY_TEXT.ecActChargeSub(), cost: 0 },
      { id: 'defend', icon: '🛡️', name: PARTY_TEXT.ecActDefend(), sub: PARTY_TEXT.ecActDefendSub(), cost: 0 },
      { id: 'light', icon: '✊', name: PARTY_TEXT.ecActLight(), sub: PARTY_TEXT.ecActLightSub(), cost: 1 },
      { id: 'heavy', icon: '💥', name: PARTY_TEXT.ecActHeavy(), sub: PARTY_TEXT.ecActHeavySub(), cost: 2 },
    ];

    this.actionBarEl.innerHTML = '';
    for (const act of actions) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const lackEnergy = myEnergy < act.cost;
      const isSelected = this.myPendingAction === act.id && this.phase === 'choosing';
      btn.className = `ec-act-btn ec-act-${act.id}${isSelected ? ' selected' : ''}${lackEnergy ? ' no-energy' : ''}`;
      btn.disabled = lockedAll || lackEnergy;
      btn.innerHTML = `
        <span class="ec-act-ico">${act.icon}</span>
        <span class="ec-act-name">${act.name}</span>
        <span class="ec-act-sub">${act.sub}</span>
      `;
      btn.addEventListener('click', () => this.handleChooseAction(act.id));
      this.actionBarEl.appendChild(btn);
    }

    // Bottom status line
    const modeTag = this.isOnline()
      ? PARTY_TEXT.onlineTag(oppName)
      : PARTY_TEXT.soloTag();
    this.bottomStatusEl.innerHTML = `<span class="tt-status-score">${modeTag}</span>`;

    // Victory / Defeat Overlay
    if (this.phase === 'finished') {
      this.winBannerEl.classList.remove('hidden');
      const winText =
        this.winner === mySlot
          ? PARTY_TEXT.youWin()
          : this.winner === 'draw'
            ? PARTY_TEXT.drawTitle()
            : PARTY_TEXT.partnerWin(oppName);
      this.winBannerEl.innerHTML = `
        <div class="tt-win-text">⚡ ${winText}</div>
        <div class="ec-win-sub">${myName} ${this.formatHearts(this.hp[mySlot])} · ${oppName} ${this.formatHearts(this.hp[oppSlot])}</div>
        <div class="tt-win-actions">
          <button type="button" class="btn-primary tabletop-btn" data-ec-rematch>${PARTY_TEXT.playAgain()}</button>
          <button type="button" class="btn-secondary tabletop-btn" data-ec-leave>${PARTY_TEXT.exitTabletop()}</button>
        </div>
      `;
      this.winBannerEl.querySelector('[data-ec-rematch]')?.addEventListener('click', () => {
        this.startNewMatch(true);
      });
      this.winBannerEl.querySelector('[data-ec-leave]')?.addEventListener('click', () => {
        this.close();
      });
    } else {
      this.winBannerEl.classList.add('hidden');
    }
  }
}
