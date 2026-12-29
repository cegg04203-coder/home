import type { CharacterId } from '../types';

export type DreamRealmId = 'mirror_lake' | 'starry_library' | 'daffodil_bay';

export type DaffodilBayMood = 0 | 1;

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
      realm?: DreamRealmId;
    }
  | {
      kind: 'ripple_pulse';
      id: string;
      fromId: string;
      fromName: string;
      x: number;
      y: number;
      z: number;
      tintHex: number;
      realm?: DreamRealmId;
    }
  | {
      kind: 'jellyfish_bounce';
      index: number;
      fromId: string;
    }
  | {
      kind: 'realm_shift';
      fromId: string;
      fromName: string;
      toRealm: DreamRealmId;
      discovered: boolean;
    }
  | {
      kind: 'station_lamp_toggle';
      index: number;
      bright: boolean;
      fromId: string;
    }
  | {
      kind: 'star_train';
      fromId: string;
      fromName: string;
      summoned: boolean;
    }
  | {
      kind: 'daffodil_mood';
      mood: DaffodilBayMood;
      fromId: string;
      fromName: string;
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
  realm?: DreamRealmId;
  sitting?: boolean;
  seatIndex?: number;
  bayMood?: DaffodilBayMood;
  t: number;
}
