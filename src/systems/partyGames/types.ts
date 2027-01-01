import type {
  CharacterId,
  CostumeId,
  Dir8,
  EmoteId,
  NetworkDiagnostics,
  OutfitParts,
  PlayerState,
  ScooterLiveryId,
  WorldSyncState,
} from '../../types';
import type { WyrQuestion } from './wyrData';

export type PartyGameId =
  | 'snakes'
  | 'gobblet'
  | 'wyr'
  | 'sate'
  | 'wordchain'
  | 'bombgrid'
  | 'scooter'
  | 'energyclash'
  | 'pillowduel'
  | 'badminton'
  | 'tongxin'
  | 'lantern'
  | 'lanternWalk'
  | 'guesswho'
  | 'sevenfive'
  | 'uno';

export type SevenFiveSuit = 'S' | 'H' | 'C' | 'D' | 'J';
export type SevenFiveRank =
  | '4'
  | '6'
  | '8'
  | '9'
  | '10'
  | 'J'
  | 'Q'
  | 'K'
  | 'A'
  | '3'
  | '2'
  | '5'
  | 'SJ'
  | 'BJ'
  | '7';

export interface SevenFiveCard {
  id: string;
  rank: SevenFiveRank;
  suit: SevenFiveSuit;
}

export interface SevenFiveSyncState {
  gameId: string;
  seq: number;
  bombMode: boolean;
  phase: 'lobby' | 'playing' | 'finished';
  turn: PartySlot;
  hands: { host: SevenFiveCard[]; guest: SevenFiveCard[] };
  deckCount: number;
  scores: { host: number; guest: number };
  trickCards: SevenFiveCard[];
  trickPoints: number;
  lastPlay: { slot: PartySlot; cards: SevenFiveCard[]; label: string } | null;
  lastEvent: string;
  winner: PartySlot | 'draw' | null;
}

export type UnoColor = 'red' | 'yellow' | 'blue' | 'green';
export type UnoCardColor = UnoColor | 'wild';
export type UnoCardValue =
  | '0'
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | 'skip'
  | 'reverse'
  | 'draw2'
  | 'wild'
  | 'wild4';

export interface UnoCard {
  id: string;
  color: UnoCardColor;
  value: UnoCardValue;
}

export interface UnoSyncState {
  gameId: string;
  seq: number;
  phase: 'lobby' | 'playing' | 'finished';
  turn: PartySlot;
  activeColor: UnoColor;
  topCard: UnoCard | null;
  deckCount: number;
  hands: { host: UnoCard[]; guest: UnoCard[] };
  drawnPlayableId: string | null;
  unoSafe: { host: boolean; guest: boolean };
  unoVulnerable: PartySlot | null;
  lastEvent: string;
  winner: PartySlot | null;
}
export type BadmintonCourtId = 'courtyard' | 'seaside' | 'nighthall';
export type BadmintonRacketSkinId = 'wood' | 'mint' | 'sunset' | 'cyan_night' | 'sakura';
export type BadmintonScoreLimit = 7 | 11;
export type BadmintonShotType =
  | 'serve_short'
  | 'serve_high'
  | 'serve_flick'
  | 'net_drop'
  | 'lift'
  | 'drive'
  | 'soft_block'
  | 'clear'
  | 'drop'
  | 'smash'
  | 'jump_smash'
  | 'jump_slice'
  | 'attack_clear';
export type PartySlot = 'host' | 'guest';
export type EnergyClashAction = 'charge' | 'defend' | 'light' | 'heavy';
export type PillowDuelStage = 'living' | 'terrace' | 'beach';
export type PillowSkinId = 'cloud' | 'batik' | 'porcelain' | 'cyber' | 'baguette';
export type PillowUltSkillId =
  | 'pillow_nova'
  | 'meteor_pillows'
  | 'phantom_strike'
  | 'feather_tornado'
  | 'spring_shield'
  | 'feather_veil';
export type PillowMaterialId = 'cotton' | 'feather_fast' | 'memory_heavy' | 'buckwheat_hard';
export type PajamaArmorId = 'standard_pajama' | 'thick_robe' | 'silk_pajama' | 'plush_shoulder';
export type PillowTrinketId =
  | 'earplugs'
  | 'alarm_clock'
  | 'spare_mini'
  | 'silk_eyemask'
  | 'spring_slippers';

export interface PillowLoadout {
  material: PillowMaterialId;
  armor: PajamaArmorId;
  trinkets: PillowTrinketId[];
}
export type PillowComboStep = 1 | 2 | 3;
export type PillowDuelItemKind = 'giant_pillow' | 'slipper';
export type PillowDuelMoveKind =
  | 'light'
  | 'heavy'
  | 'air_slam'
  | 'uppercut'
  | 'giant'
  | 'slipper'
  | 'mini_pillow'
  | 'special';
export type PillowDuelFighterState =
  | 'idle'
  | 'walk'
  | 'dash'
  | 'dodge'
  | 'jump'
  | 'light'
  | 'heavy'
  | 'air_slam'
  | 'uppercut'
  | 'guard'
  | 'parry'
  | 'special'
  | 'throw'
  | 'mini_throw'
  | 'hurt'
  | 'guard_break'
  | 'ko'
  | 'win';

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
      questions?: WyrQuestion[];
      source?: 'ai' | 'local';
      styleTag?: string;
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

  // === 6. Bomb Grid (Dual Independent 3x3 Minefields, anti-cheat isolated) ===
  | {
      game: 'bombgrid';
      k: 'start';
      gameId: string;
      firstTurn: PartySlot;
      starterName: string;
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
      k: 'step_req';
      gameId: string;
      seq: number;
      slot: PartySlot;
      cell: number;
      senderName: string;
    }
  | {
      game: 'bombgrid';
      k: 'step_res';
      gameId: string;
      seq: number;
      actorSlot: PartySlot;
      cell: number;
      isMine: boolean;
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
  | { game: 'energyclash'; k: 'exit'; gameId: string | null; byName: string }

  // === 9. Pillow Duel (1v1 Landscape Cozy Fighting Game) ===
  | {
      game: 'pillowduel';
      k: 'start';
      gameId: string;
      stage: PillowDuelStage;
      starterName: string;
      starterSlot?: PartySlot;
      pillowSkin?: PillowSkinId;
      ultSkillId?: PillowUltSkillId;
      loadout?: PillowLoadout;
    }
  | {
      game: 'pillowduel';
      k: 'stage';
      gameId: string;
      stage: PillowDuelStage;
    }
  | {
      game: 'pillowduel';
      k: 'skin';
      gameId: string | null;
      slot: PartySlot;
      pillowSkin: PillowSkinId;
    }
  | {
      game: 'pillowduel';
      k: 'ult_skill';
      gameId: string | null;
      slot: PartySlot;
      ultSkillId: PillowUltSkillId;
    }
  | {
      game: 'pillowduel';
      k: 'loadout';
      gameId: string | null;
      slot: PartySlot;
      loadout: PillowLoadout;
    }
  | {
      game: 'pillowduel';
      k: 'ult_cast';
      gameId: string;
      round: number;
      slot: PartySlot;
      ultSkillId: PillowUltSkillId;
      x: number;
      y: number;
      facing: 1 | -1;
      pillowSkin: PillowSkinId;
      targets?: number[];
      healHp?: number;
    }
  | {
      game: 'pillowduel';
      k: 'round_start';
      gameId: string;
      round: number;
      winsHost: number;
      winsGuest: number;
    }
  | {
      game: 'pillowduel';
      k: 'hit';
      gameId: string;
      round: number;
      hitId: string;
      attackerSlot: PartySlot;
      attackerSkin?: PillowSkinId;
      moveKind: PillowDuelMoveKind;
      comboStep?: PillowComboStep;
      damage: number;
      knockbackX: number;
      knockbackY: number;
      guardBreak: boolean;
      poiseBonus?: number;
      guardBreakMul?: number;
      antiAir?: boolean;
      hitX: number;
      hitY: number;
      projId?: string;
    }
  | {
      game: 'pillowduel';
      k: 'hit_confirm';
      gameId: string;
      round: number;
      hitId: string;
      attackerSlot: PartySlot;
      defenderSlot: PartySlot;
      attackerSkin?: PillowSkinId;
      moveKind: PillowDuelMoveKind;
      comboStep?: PillowComboStep;
      damage: number;
      newHp: number;
      newEnergy: number;
      brokeGuard: boolean;
      chipGuard?: boolean;
      guardHitsLeft?: number;
      antiAir?: boolean;
      hitX: number;
      hitY: number;
    }
  | {
      game: 'pillowduel';
      k: 'dodge';
      gameId: string;
      round: number;
      hitId?: string;
      defenderSlot: PartySlot;
      dodgeDir: 1 | -1;
      x: number;
      y: number;
    }
  | {
      game: 'pillowduel';
      k: 'parry';
      gameId: string;
      round: number;
      hitId: string;
      defenderSlot: PartySlot;
      specialParry?: boolean;
      healedHp?: number;
      newHp?: number;
      reflectedProj?: {
        id: string;
        kind?: 'slipper' | 'mini_pillow';
        pillowSkin?: PillowSkinId;
        x: number;
        y: number;
        vx: number;
        vy: number;
      };
    }
  | {
      game: 'pillowduel';
      k: 'blocked';
      gameId: string;
      round: number;
      hitId: string;
      defenderSlot: PartySlot;
      reason?: string;
    }
  | {
      game: 'pillowduel';
      k: 'projectile';
      gameId: string;
      round: number;
      projId: string;
      ownerSlot: PartySlot;
      kind: 'slipper' | 'mini_pillow' | 'tornado' | 'cannon';
      pillowSkin?: PillowSkinId;
      x: number;
      y: number;
      vx: number;
      vy: number;
    }
  | {
      game: 'pillowduel';
      k: 'vfx';
      gameId: string;
      round: number;
      slot: PartySlot;
      kind: 'air_slam_land' | 'uppercut_launch';
      x: number;
      y: number;
      facing: 1 | -1;
      pillowSkin: PillowSkinId;
    }
  | {
      game: 'pillowduel';
      k: 'item_spawn';
      gameId: string;
      round: number;
      itemId: number;
      kind: PillowDuelItemKind;
      x: number;
    }
  | {
      game: 'pillowduel';
      k: 'item_pick';
      gameId: string;
      round: number;
      itemId: number;
      slot: PartySlot;
    }
  | {
      game: 'pillowduel';
      k: 'round_end';
      gameId: string;
      round: number;
      winnerSlot: PartySlot | 'draw';
      winsHost: number;
      winsGuest: number;
      matchWinner: PartySlot | 'draw' | null;
      reason: 'ko' | 'timeout';
      perfect?: boolean;
    }
  | {
      game: 'pillowduel';
      k: 'rematch_ready';
      gameId: string;
      slot: PartySlot;
      ready: boolean;
      stage: PillowDuelStage;
      pillowSkin: PillowSkinId;
      ultSkillId: PillowUltSkillId;
      loadout: PillowLoadout;
      senderName: string;
    }
  | { game: 'pillowduel'; k: 'sync_req'; gameId: string; slot: PartySlot }
  | { game: 'pillowduel'; k: 'exit'; gameId: string | null; byName: string }

  // === 10. Tongxin Co-op Rope Platformer (同心闯关) ===
  | {
      game: 'tongxin';
      k: 'start';
      gameId: string;
      levelIndex: number;
      bgTheme: 'pixel_villa' | 'borobudur';
      starterName: string;
    }
  | {
      game: 'tongxin';
      k: 'reset';
      gameId: string;
      levelIndex: number;
    }
  | {
      game: 'tongxin';
      k: 'bg';
      gameId: string;
      theme: 'pixel_villa' | 'borobudur';
    }
  | {
      game: 'tongxin';
      k: 'orb_sync';
      gameId: string;
      levelIndex: number;
      orbs: Array<{
        id: number;
        x: number;
        y: number;
        vx: number;
        vy: number;
        r: number;
        kind: 'stone' | 'firefly';
        color: 'amber' | 'jade' | 'gold';
        bounces: number;
        rotation: number;
        vRot: number;
        life: number;
      }>;
    }
  | {
      game: 'tongxin';
      k: 'event';
      gameId: string;
      levelIndex: number;
      eventKind: 'star' | 'switch' | 'tile_break' | 'victory';
      targetId?: string;
      stars?: number;
    }
  | { game: 'tongxin'; k: 'sync_req'; gameId: string }
  | { game: 'tongxin'; k: 'exit'; gameId: string | null; byName: string }

  // === 11. Rainy Night Lantern Keeper (雨夜守灯 · Penjaga Lentera) ===
  | {
      game: 'lantern';
      k: 'role_pick';
      gameId: string;
      role: 'cn' | 'id';
      slot: PartySlot;
      senderName: string;
    }
  | {
      game: 'lantern';
      k: 'start';
      gameId: string;
      role: 'cn' | 'id';
      starterName: string;
    }
  | {
      game: 'lantern';
      k: 'abacus';
      gameId: string;
      rods: [number, number, number];
      solved: boolean;
    }
  | {
      game: 'lantern';
      k: 'teak_dial';
      gameId: string;
      hour: number;
      minute: number;
      icon: 'tea' | 'lantern' | 'bamboo' | 'jasmine';
      solved: boolean;
    }
  | {
      game: 'lantern';
      k: 'puppets';
      gameId: string;
      order: Array<'gunungan' | 'male' | 'female' | null>;
      aligned: boolean;
    }
  | {
      game: 'lantern';
      k: 'bookshelf';
      gameId: string;
      chars: [string, string, string];
      solved: boolean;
    }
  | {
      game: 'lantern';
      k: 'altar';
      gameId: string;
      slots: Partial<
        Record<
          'east' | 'south' | 'west' | 'north' | 'center',
          'watch' | 'tea' | 'batik' | 'jasmine' | 'wayang' | null
        >
      >;
    }
  | {
      game: 'lantern';
      k: 'altar_ignite';
      gameId: string;
      success: boolean;
      completedAt?: number;
      wrongDirs?: string[];
    }
  | { game: 'lantern'; k: 'sync_req'; gameId: string }
  | {
      game: 'lantern';
      k: 'sync';
      gameId: string;
      act: 1 | 2 | 3 | 4;
      abacus: [number, number, number];
      abacusSolved: boolean;
      dialHour: number;
      dialMinute: number;
      dialIcon: 'tea' | 'lantern' | 'bamboo' | 'jasmine';
      dialSolved: boolean;
      puppets: Array<'gunungan' | 'male' | 'female' | null>;
      puppetsAligned: boolean;
      bookshelfChars: [string, string, string];
      bookshelfSolved: boolean;
      altarSlots: Partial<
        Record<
          'east' | 'south' | 'west' | 'north' | 'center',
          'watch' | 'tea' | 'batik' | 'jasmine' | 'wayang' | null
        >
      >;
      completedAt: number | null;
      roles: Partial<Record<PartySlot, 'cn' | 'id'>>;
    }
  | { game: 'lantern'; k: 'reset'; gameId: string; starterName: string }
  | { game: 'lantern'; k: 'exit'; gameId: string | null; byName: string }

  // === 12. Rainy Night Lantern Walk Exploration (雨夜守灯·漫步版 · Penjaga Lentera · Eksplorasi) ===
  | {
      game: 'lanternWalk';
      k: 'role_pick';
      gameId: string;
      role: 'cn' | 'id';
      slot: PartySlot;
      senderName: string;
    }
  | {
      game: 'lanternWalk';
      k: 'start';
      gameId: string;
      role: 'cn' | 'id';
      starterName: string;
    }
  | {
      game: 'lanternWalk';
      k: 'pos';
      gameId: string;
      slot: PartySlot;
      room: 'cn' | 'id' | 'morning';
      act: 1 | 2 | 3 | 4;
      x: number;
      y: number;
      dir: Dir8;
      moving: boolean;
    }
  | {
      game: 'lanternWalk';
      k: 'abacus';
      gameId: string;
      rods: [number, number, number];
      solved: boolean;
    }
  | {
      game: 'lanternWalk';
      k: 'teak_dial';
      gameId: string;
      hour: number;
      minute: number;
      icon: 'tea' | 'lantern' | 'bamboo' | 'jasmine';
      solved: boolean;
    }
  | {
      game: 'lanternWalk';
      k: 'puppets';
      gameId: string;
      order: Array<'gunungan' | 'male' | 'female' | null>;
      aligned: boolean;
    }
  | {
      game: 'lanternWalk';
      k: 'bookshelf';
      gameId: string;
      chars: [string, string, string];
      solved: boolean;
    }
  | {
      game: 'lanternWalk';
      k: 'altar';
      gameId: string;
      slots: Partial<
        Record<
          'east' | 'south' | 'west' | 'north' | 'center',
          'watch' | 'tea' | 'batik' | 'jasmine' | 'wayang' | null
        >
      >;
    }
  | {
      game: 'lanternWalk';
      k: 'altar_ignite';
      gameId: string;
      success: boolean;
      completedAt?: number;
      wrongDirs?: string[];
    }
  | { game: 'lanternWalk'; k: 'sync_req'; gameId: string }
  | {
      game: 'lanternWalk';
      k: 'sync';
      gameId: string;
      act: 1 | 2 | 3 | 4;
      abacus: [number, number, number];
      abacusSolved: boolean;
      dialHour: number;
      dialMinute: number;
      dialIcon: 'tea' | 'lantern' | 'bamboo' | 'jasmine';
      dialSolved: boolean;
      puppets: Array<'gunungan' | 'male' | 'female' | null>;
      puppetsAligned: boolean;
      bookshelfChars: [string, string, string];
      bookshelfSolved: boolean;
      altarSlots: Partial<
        Record<
          'east' | 'south' | 'west' | 'north' | 'center',
          'watch' | 'tea' | 'batik' | 'jasmine' | 'wayang' | null
        >
      >;
      completedAt: number | null;
      roles: Partial<Record<PartySlot, 'cn' | 'id'>>;
    }
  | { game: 'lanternWalk'; k: 'reset'; gameId: string; starterName: string }
  | { game: 'lanternWalk'; k: 'exit'; gameId: string | null; byName: string }

  // === 13. Pure 2.5D Pixel Badminton (纯粹羽毛球对战) ===
  | {
      game: 'badminton';
      k: 'court';
      gameId: string | null;
      court: BadmintonCourtId;
    }
  | {
      game: 'badminton';
      k: 'rule';
      gameId: string | null;
      scoreLimit: BadmintonScoreLimit;
    }
  | {
      game: 'badminton';
      k: 'skin';
      gameId: string | null;
      slot: PartySlot;
      racketSkin: BadmintonRacketSkinId;
    }
  | {
      game: 'badminton';
      k: 'ready';
      gameId: string | null;
      slot: PartySlot;
      ready: boolean;
      court: BadmintonCourtId;
      scoreLimit: BadmintonScoreLimit;
      racketSkin: BadmintonRacketSkinId;
      senderName: string;
    }
  | {
      game: 'badminton';
      k: 'start';
      gameId: string;
      court: BadmintonCourtId;
      scoreLimit: BadmintonScoreLimit;
      firstServer: PartySlot;
      hostSkin?: BadmintonRacketSkinId;
      guestSkin?: BadmintonRacketSkinId;
      starterName: string;
    }
  | {
      game: 'badminton';
      k: 'stroke';
      gameId: string;
      rallyId: number;
      hitSeq: number;
      hitterSlot: PartySlot;
      shotType: BadmintonShotType;
      sweetSpot: boolean;
      isServe: boolean;
      isDiagonal: boolean;
      sx: number;
      sy: number;
      sz: number;
      vx: number;
      vy: number;
      vz: number;
    }
  | {
      game: 'badminton';
      k: 'point';
      gameId: string;
      rallyId: number;
      winnerSlot: PartySlot;
      reason: 'in' | 'out' | 'net';
      scoreHost: number;
      scoreGuest: number;
      nextServer: PartySlot;
      matchWinner: PartySlot | null;
      landX: number;
      landY: number;
    }
  | { game: 'badminton'; k: 'sync_req'; gameId: string; slot: PartySlot }
  | {
      game: 'badminton';
      k: 'sync';
      gameId: string;
      court: BadmintonCourtId;
      scoreLimit: BadmintonScoreLimit;
      scoreHost: number;
      scoreGuest: number;
      serverSlot: PartySlot;
      rallyId: number;
    }
  | { game: 'badminton'; k: 'exit'; gameId: string | null; byName: string }

  // === 14. Guess Who? (猜猜我是谁 / Tebak Siapa?) ===
  | {
      game: 'guesswho';
      k: 'start';
      gameId: string;
      firstTurn: PartySlot;
      starterName: string;
    }
  | {
      game: 'guesswho';
      k: 'ready';
      gameId: string;
      slot: PartySlot;
      remaining: number;
      senderName: string;
    }
  | {
      game: 'guesswho';
      k: 'remaining';
      gameId: string;
      slot: PartySlot;
      remaining: number;
    }
  | {
      game: 'guesswho';
      k: 'ask';
      gameId: string;
      seq: number;
      slot: PartySlot;
      text: string;
      traitKey?: string;
      senderName: string;
    }
  | {
      game: 'guesswho';
      k: 'answer';
      gameId: string;
      seq: number;
      slot: PartySlot;
      yes: boolean;
      senderName: string;
    }
  | {
      game: 'guesswho';
      k: 'end_turn';
      gameId: string;
      seq: number;
      nextTurn: PartySlot;
    }
  | {
      game: 'guesswho';
      k: 'guess';
      gameId: string;
      seq: number;
      slot: PartySlot;
      guessedId: string;
      mySecretId: string;
      senderName: string;
    }
  | {
      game: 'guesswho';
      k: 'guess_reveal';
      gameId: string;
      seq: number;
      responderSlot: PartySlot;
      responderSecretId: string;
      correct: boolean;
    }
  | { game: 'guesswho'; k: 'sync_req'; gameId: string; slot: PartySlot }
  | {
      game: 'guesswho';
      k: 'sync';
      gameId: string;
      seq: number;
      phase: 'pick' | 'playing' | 'finished';
      turn: PartySlot;
      ready: { host: boolean; guest: boolean };
      remaining: { host: number; guest: number };
      pendingQuestion: {
        seq: number;
        asker: PartySlot;
        text: string;
        traitKey?: string;
        answer: boolean | null;
      } | null;
      winner: PartySlot | null;
      revealedSecrets?: Partial<Record<PartySlot, string>>;
    }
  | { game: 'guesswho'; k: 'exit'; gameId: string | null; byName: string }

  // === 15. Seven-Jokers-Five-Two-Three (七王五二三) ===
  | {
      game: 'sevenfive';
      k: 'start';
      state: SevenFiveSyncState;
      starterName: string;
    }
  | {
      game: 'sevenfive';
      k: 'state';
      state: SevenFiveSyncState;
      sfx?: 'play' | 'strong' | 'pass' | 'score' | 'deal' | 'win';
    }
  | {
      game: 'sevenfive';
      k: 'action';
      gameId: string;
      expectSeq: number;
      slot: PartySlot;
      act: 'play' | 'pass';
      cardIds?: string[];
      senderName: string;
    }
  | {
      game: 'sevenfive';
      k: 'rule';
      bombMode: boolean;
    }
  | { game: 'sevenfive'; k: 'sync_req'; gameId: string; slot: PartySlot }
  | { game: 'sevenfive'; k: 'exit'; gameId: string | null; byName: string }

  // === 16. UNO (经典双人卡牌) ===
  | {
      game: 'uno';
      k: 'start';
      state: UnoSyncState;
      starterName: string;
    }
  | {
      game: 'uno';
      k: 'state';
      state: UnoSyncState;
      sfx?: 'play' | 'strong' | 'deal' | 'wild' | 'uno' | 'catch' | 'pass' | 'win';
    }
  | {
      game: 'uno';
      k: 'action';
      gameId: string;
      expectSeq: number;
      slot: PartySlot;
      act: 'play' | 'draw' | 'pass_drawn' | 'call_uno' | 'catch_uno';
      cardId?: string;
      chosenColor?: UnoColor;
      senderName: string;
    }
  | { game: 'uno'; k: 'sync_req'; gameId: string; slot: PartySlot }
  | { game: 'uno'; k: 'exit'; gameId: string | null; byName: string };

export interface BadmintonStatePacket {
  gameId: string;
  slot: PartySlot;
  rallyId: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  stamina: number;
  racketSkin: BadmintonRacketSkinId;
  swingKind: 'light' | 'far' | 'smash' | 'jump_smash' | 'jump_slice' | null;
  swingTimer: number;
  lungeTimer: number;
  seq: number;
}

export interface LanternWalkStatePacket {
  gameId: string;
  slot: PartySlot;
  room: 'cn' | 'id' | 'morning';
  act: 1 | 2 | 3 | 4;
  x: number;
  y: number;
  dir: Dir8;
  moving: boolean;
  walkPhase: number;
  seq: number;
}

export interface TongxinStatePacket {
  gameId: string;
  slot: PartySlot;
  levelIndex: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  anchored: boolean;
  dangling: boolean;
  emote: string;
  seq: number;
}

export interface PillowStatePacket {
  gameId: string;
  slot: PartySlot;
  round: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  state: PillowDuelFighterState;
  stateTime: number;
  hp: number;
  energy: number;
  item: PillowDuelItemKind | null;
  itemCharges: number;
  pillowSkin?: PillowSkinId;
  ultSkillId?: PillowUltSkillId;
  comboStep?: PillowComboStep;
  invulnMs?: number;
  guardGauge?: number;
  guardHitsLeft?: number;
  guardExhaustMs?: number;
  springShieldMs?: number;
  seq: number;
}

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
  getNetworkDiagnostics?: () => NetworkDiagnostics;
  getPreviewSpriteCanvas?: (character: CharacterId, costume: CostumeId, parts?: OutfitParts) => HTMLCanvasElement;
  onEmote?: (emote: EmoteId) => void;
  sendPacket: (msg: PartyGameMsg) => void;
  sendScooterProgress?: (pkt: ScooterProgressPacket) => void;
  sendPillowState?: (pkt: PillowStatePacket) => void;
  sendBadmintonState?: (pkt: BadmintonStatePacket) => void;
  sendTongxinState?: (pkt: TongxinStatePacket) => void;
  sendLanternWalkState?: (pkt: LanternWalkStatePacket) => void;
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
  onPlayPillowWhoosh?: (heavy?: boolean) => void;
  onPlayPillowHit?: (kind: 'light' | 'heavy' | 'giant' | 'special') => void;
  onPlayPillowParry?: () => void;
  onPlayPillowJump?: () => void;
  onPlayPillowPickup?: () => void;
  onPlayPillowKo?: () => void;
  onPlayPillowSpecial?: () => void;
  onPlayPillowPerfect?: () => void;
  onPlayBadmintonHit?: (kind: 'soft' | 'normal' | 'sweet' | 'smash') => void;
  onPlayBadmintonNetClip?: () => void;
  onPlayBadmintonJump?: () => void;
  onPlayBadmintonPoint?: (won: boolean) => void;
  onPlayCardFlip?: () => void;
  onPlayCardDeal?: () => void;
  onPlayCardPlay?: (strong?: boolean) => void;
  onPlayCardScore?: () => void;
  onPlayCardPass?: () => void;
  onPlayWildColor?: () => void;
  onPlayUnoShout?: () => void;
  onBackToLobby?: () => void;
  onSetScooterEngine?: (active: boolean, speedRatio?: number, boosting?: boolean) => void;
  onPlayCelebration: () => void;
  onCelebrationBurst: () => void;
  onSystemChat: (text: string, celebration?: boolean) => void;
  onExitToRoad?: () => void;
}
