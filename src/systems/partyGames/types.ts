import type {
  CharacterId,
  CostumeId,
  EmoteId,
  OutfitParts,
  PlayerState,
  ScooterLiveryId,
  WorldSyncState,
} from '../../types';

export type PartyGameId =
  | 'snakes'
  | 'gobblet'
  | 'wyr'
  | 'sate'
  | 'wordchain'
  | 'bombgrid'
  | 'scooter'
  | 'energyclash';
export type PartySlot = 'host' | 'guest';
export type EnergyClashAction = 'charge' | 'defend' | 'light' | 'heavy';

export type SnakesBoardSize = 6 | 8;
export type GobbletSize = 1 | 2 | 3; // 1 = Small, 2 = Medium, 3 = Large
export type WordChainLangMode = 'zh' | 'id';

export interface GobbletPiece {
  id: string;
  owner: PartySlot;
  size: GobbletSize;
}

export type PartyGameMsg =
  // === 1. Snakes & Ladders ===
  | {
      game: 'snakes';
      k: 'start';
      gameId: string;
      boardSize: SnakesBoardSize;
      firstTurn: PartySlot;
      starterName: string;
    }
  | {
      game: 'snakes';
      k: 'roll';
      gameId: string;
      turnSeq: number;
      slot: PartySlot;
      dice: number;
      fromPos: number;
      rawPos: number;
      finalPos: number;
      jumpKind: 'none' | 'ladder' | 'snake';
      nextTurn: PartySlot;
      winner: PartySlot | null;
      rollerName: string;
    }
  | {
      game: 'snakes';
      k: 'sync';
      gameId: string;
      boardSize: SnakesBoardSize;
      turnSeq: number;
      positions: { host: number; guest: number };
      turn: PartySlot;
      winner: PartySlot | null;
      lastDice: number | null;
      lastNote: string;
    }
  | { game: 'snakes'; k: 'sync_req'; gameId: string }
  | { game: 'snakes'; k: 'exit'; gameId: string | null; byName: string }

  // === 2. Gobblet Tic-Tac-Toe ===
  | {
      game: 'gobblet';
      k: 'start';
      gameId: string;
      firstTurn: PartySlot;
      starterName: string;
    }
  | {
      game: 'gobblet';
      k: 'move';
      gameId: string;
      moveSeq: number;
      slot: PartySlot;
      from: { kind: 'tray'; pieceId: string } | { kind: 'cell'; index: number };
      toCell: number;
      byName: string;
    }
  | {
      game: 'gobblet';
      k: 'sync';
      gameId: string;
      moveSeq: number;
      board: GobbletPiece[][];
      trays: { host: GobbletPiece[]; guest: GobbletPiece[] };
      turn: PartySlot;
      winner: PartySlot | 'draw' | null;
      winLine: number[];
    }
  | { game: 'gobblet'; k: 'sync_req'; gameId: string }
  | { game: 'gobblet'; k: 'exit'; gameId: string | null; byName: string }

  // === 3. Would You Rather (Double-Blind) ===
  | {
      game: 'wyr';
      k: 'start';
      gameId: string;
      questionIds: string[];
      starterName: string;
    }
  | {
      game: 'wyr';
      k: 'lock';
      gameId: string;
      qIndex: number;
      slot: PartySlot;
      senderName: string;
    }
  | {
      game: 'wyr';
      k: 'reveal';
      gameId: string;
      qIndex: number;
      slot: PartySlot;
      choice: 'A' | 'B';
      senderName: string;
    }
  | {
      game: 'wyr';
      k: 'next';
      gameId: string;
      qIndex: number;
    }
  | { game: 'wyr'; k: 'sync_req'; gameId: string; qIndex: number; slot: PartySlot }
  | { game: 'wyr'; k: 'exit'; gameId: string | null; byName: string }

  // === 4. Courtyard Sate Grill Rhythm ===
  | {
      game: 'sate';
      k: 'start';
      gameId: string;
      startedAt: number;
      durationSec: number;
      starterName: string;
    }
  | {
      game: 'sate';
      k: 'score';
      gameId: string;
      slot: PartySlot;
      score: number;
      perfects: number;
      burnt: number;
      combo: number;
      senderName: string;
    }
  | {
      game: 'sate';
      k: 'finish';
      gameId: string;
      slot: PartySlot;
      score: number;
      perfects: number;
      burnt: number;
      senderName: string;
    }
  | { game: 'sate'; k: 'sync_req'; gameId: string }
  | { game: 'sate'; k: 'exit'; gameId: string | null; byName: string }

  // === 5. Word Chain (Sambung Kata) ===
  | {
      game: 'wordchain';
      k: 'start';
      gameId: string;
      mode: WordChainLangMode;
      firstTurn: PartySlot;
      seedWord: string;
      starterName: string;
    }
  | {
      game: 'wordchain';
      k: 'submit';
      gameId: string;
      stepSeq: number;
      slot: PartySlot;
      word: string;
      nextTurn: PartySlot;
      senderName: string;
    }
  | {
      game: 'wordchain';
      k: 'penalty';
      gameId: string;
      stepSeq: number;
      slot: PartySlot;
      reason: 'timeout' | 'invalid';
      heartsLeft: number;
      nextTurn: PartySlot;
      winner: PartySlot | null;
      senderName: string;
    }
  | {
      game: 'wordchain';
      k: 'sync';
      gameId: string;
      mode: WordChainLangMode;
      stepSeq: number;
      chain: Array<{ word: string; by: string; slot: PartySlot | 'seed' }>;
      hearts: { host: number; guest: number };
      turn: PartySlot;
      turnRemainingMs: number;
      winner: PartySlot | null;
    }
  | { game: 'wordchain'; k: 'sync_req'; gameId: string }
  | { game: 'wordchain'; k: 'exit'; gameId: string | null; byName: string }

  // === 6. Bomb Grid (3x3 Blind Minefield, anti-cheat isolated) ===
  | {
      game: 'bombgrid';
      k: 'start';
      gameId: string;
      firstTurn: PartySlot;
      friendlyFire: boolean;
      starterName: string;
    }
  | {
      game: 'bombgrid';
      k: 'mode';
      gameId: string;
      friendlyFire: boolean;
    }
  | {
      game: 'bombgrid';
      k: 'ready';
      gameId: string;
      slot: PartySlot;
      ready: boolean;
      senderName: string;
    }
  | {
      game: 'bombgrid';
      k: 'flip_req';
      gameId: string;
      seq: number;
      slot: PartySlot;
      cell: number;
      actorHasBomb: boolean;
      senderName: string;
    }
  | {
      game: 'bombgrid';
      k: 'flip_res';
      gameId: string;
      seq: number;
      actorSlot: PartySlot;
      cell: number;
      hitOpponentBomb: boolean;
      hitOwnBomb: boolean;
      responderSlot: PartySlot;
    }
  | {
      game: 'bombgrid';
      k: 'reveal_all';
      gameId: string;
      slot: PartySlot;
      bombs: number[];
    }
  | { game: 'bombgrid'; k: 'sync_req'; gameId: string; slot: PartySlot }
  | { game: 'bombgrid'; k: 'exit'; gameId: string | null; byName: string }

  // === 7. Scooter Dash (3-Lane 500m Coastal Race) ===
  | {
      game: 'scooter';
      k: 'start';
      gameId: string;
      seed: number;
      startedAt: number;
      starterName: string;
      livery: ScooterLiveryId;
    }
  | {
      game: 'scooter';
      k: 'finish';
      gameId: string;
      slot: PartySlot;
      elapsedMs: number;
      senderName: string;
      livery: ScooterLiveryId;
    }
  | { game: 'scooter'; k: 'sync_req'; gameId: string }
  | { game: 'scooter'; k: 'exit'; gameId: string | null; byName: string }

  // === 8. Energy Clash (1v1 Double-Blind Psychological Duel, anti-cheat isolated) ===
  | {
      game: 'energyclash';
      k: 'start';
      gameId: string;
      starterName: string;
    }
  | {
      game: 'energyclash';
      k: 'ready';
      gameId: string;
      round: number;
      slot: PartySlot;
      senderName: string;
    }
  | {
      game: 'energyclash';
      k: 'reveal';
      gameId: string;
      round: number;
      slot: PartySlot;
      action: EnergyClashAction;
      senderName: string;
    }
  | { game: 'energyclash'; k: 'sync_req'; gameId: string; round: number; slot: PartySlot }
  | { game: 'energyclash'; k: 'exit'; gameId: string | null; byName: string };

export interface ScooterProgressPacket {
  gameId: string;
  slot: PartySlot;
  distance: number;
  lane: number;
  boosting: boolean;
  livery: ScooterLiveryId;
}

export interface PartyGameHooks {
  getRole: () => 'solo' | 'host' | 'guest';
  isConnected: () => boolean;
  isReconnecting: () => boolean;
  isSessionLive: () => boolean;
  getLocalName: () => string;
  getPartnerName: () => string;
  getLocalPlayer?: () => PlayerState;
  getRemotePlayer?: () => PlayerState | null;
  getWorld?: () => WorldSyncState;
  getPreviewSpriteCanvas?: (character: CharacterId, costume: CostumeId, parts?: OutfitParts) => HTMLCanvasElement;
  onEmote?: (emote: EmoteId) => void;
  sendPacket: (msg: PartyGameMsg) => void;
  sendScooterProgress?: (pkt: ScooterProgressPacket) => void;
  onToast: (msg: string) => void;
  onPlayPop: (pitch?: number) => void;
  onPlayComboChord: (combo: number) => void;
  onPlayLowThud: () => void;
  onPlayBombExplosion?: () => void;
  onPlayScooterLaneWhoosh?: () => void;
  onPlaySatePickup?: () => void;
  onPlayNitroBoost?: () => void;
  onPlayScooterCrash?: (kind: 'puddle' | 'hard') => void;
  onPlayEnergyCharge?: () => void;
  onPlayEnergyPunch?: () => void;
  onPlayEnergyBlock?: () => void;
  onPlayEnergyBreak?: () => void;
  onSetScooterEngine?: (active: boolean, speedRatio?: number, boosting?: boolean) => void;
  onPlayCelebration: () => void;
  onCelebrationBurst: () => void;
  onSystemChat: (text: string, celebration?: boolean) => void;
  onExitToRoad?: () => void;
}
