import type { CharacterId } from '../types';

export type DreamEventPacket =
  | {
      kind: 'invite';
      sessionId: string;
      fromId: string;
      fromName: string;
      at: number;
    }
  | {
      kind: 'accept';
      sessionId: string;
      fromId: string;
      fromName: string;
      at: number;
    }
  | {
      kind: 'cancel';
      sessionId: string;
      fromId: string;
    }
  | {
      kind: 'wake';
      sessionId: string;
      byId: string;
      byName: string;
    }
  | {
      kind: 'wish_bubble';
      id: string;
      authorId: string;
      authorName: string;
      outfit: CharacterId;
      text: string;
      x: number;
      y: number;
      z: number;
    };

export interface DreamStatePacket {
  x: number;
  y: number;
  z: number;
  vy: number;
  yaw: number;
  jumping: boolean;
  outfit: CharacterId;
  name: string;
  t: number;
}
