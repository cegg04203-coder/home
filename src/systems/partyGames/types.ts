export type PartyGameId = 'snakes' | 'gobblet' | 'wyr' | 'sate' | 'wordchain';
export type PartySlot = 'host' | 'guest';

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
  | { game: 'wordchain'; k: 'exit'; gameId: string | null; byName: string };

export interface PartyGameHooks {
  getRole: () => 'solo' | 'host' | 'guest';
  isConnected: () => boolean;
  isReconnecting: () => boolean;
  isSessionLive: () => boolean;
  getLocalName: () => string;
  getPartnerName: () => string;
  sendPacket: (msg: PartyGameMsg) => void;
  onToast: (msg: string) => void;
  onPlayPop: (pitch?: number) => void;
  onPlayComboChord: (combo: number) => void;
  onPlayLowThud: () => void;
  onPlayCelebration: () => void;
  onCelebrationBurst: () => void;
  onSystemChat: (text: string, celebration?: boolean) => void;
}
