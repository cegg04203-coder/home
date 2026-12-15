import './style.css';
import type {
  ChatMessage,
  EmoteId,
  FloorId,
  FurnitureInstance,
  Painting,
  PlayerState,
  StickyNote,
  WorldSyncState,
} from './types';
import { loadAllAssets } from './engine/assetLoader';
import { VillaRenderer } from './engine/renderer';
import { isoToTile, resolveSlideMovement, screenDirToTileDelta, screenVecToDir8 } from './engine/iso';
import { findSeatById, getFloorColliders, getFloorMap } from './data/villaMaps';
import {
  exportSaveJson,
  importSaveJson,
  loadPersistedSave,
  savePersistedState,
} from './systems/storage';
import { CozyAudioEngine } from './systems/audio';
import { VillaNetwork, type NetPacket } from './systems/network';
import { VillaHud } from './ui/hud';
import { MiniGamesModal, createInitialGomoku, createInitialPictionary } from './ui/minigames';
import { VillaFeatureModals } from './ui/modals';

const PLAYER_SPEED = 4.6; // tiles per second
const PLAYER_RADIUS = 0.34;
const EMOTE_KEYS: EmoteId[] = ['heart', 'happy', 'coffee', 'sleepy', 'music'];

class VillaApp {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private renderer!: VillaRenderer;
  private audio = new CozyAudioEngine();
  private network!: VillaNetwork;
  private hud!: VillaHud;
  private miniGames!: MiniGamesModal;
  private featureModals!: VillaFeatureModals;

  private localPlayer: PlayerState;
  private remotePlayer: PlayerState | null = null;
  private remoteTarget: { x: number; y: number } | null = null;
  private world: WorldSyncState;

  // Input state
  private keys = new Set<string>();
  private joyVec = { x: 0, y: 0 };
  private clickTarget: { x: number; y: number; autoInteractId?: string } | null = null;
  private nearestFurniture: FurnitureInstance | null = null;

  // Floor transition fade state machine
  private floorTransition: {
    active: boolean;
    phase: 'out' | 'in';
    targetFloor: FloorId;
  } = { active: false, phase: 'out', targetFloor: 1 };

  private lastNetSyncAt = 0;
  private lastTimeMs = performance.now();

  constructor() {
    this.canvas = document.getElementById('villa-canvas') as HTMLCanvasElement;
    this.ctx = this.canvas.getContext('2d')!;

    const save = loadPersistedSave();
    const f1 = getFloorMap(1);

    this.localPlayer = {
      id: `p-${Math.random().toString(36).slice(2, 8)}`,
      name: save.nickname,
      outfit: save.outfit,
      floor: 1,
      x: f1.spawnPos.x,
      y: f1.spawnPos.y,
      dir: 'SE',
      pose: 'idle',
      walkPhase: 0,
      seatId: null,
      heldItem: 'none',
      bubbleText: '',
      bubbleUntil: 0,
      emote: null,
      emoteUntil: 0,
    };

    this.world = {
      timeOfDay: save.timeOfDay,
      weather: save.weather,
      bedsideLamps: { ...save.bedsideLamps },
      tableItems: [],
      notes: save.notes,
      paintings: save.paintings,
      radio: {
        rain: 0,
        fireplace: 0,
        pages: 0,
        masterMute: false,
        trackName: null,
        trackPlaying: false,
        sharedBy: null,
      },
      gomoku: createInitialGomoku(),
      pictionary: createInitialPictionary(),
      catLastPetAt: 0,
    };
  }

  public async init(): Promise<void> {
    const assets = await loadAllAssets();
    this.renderer = new VillaRenderer(assets);
    this.renderer.zoom = Math.max(1.35, Math.min(2.05, window.innerWidth / 740));
    this.renderer.snapCameraTo(this.localPlayer);

    this.setupNetwork();
    this.setupModalsAndHud();
    this.setupInputListeners();
    this.handleResize();
    window.addEventListener('resize', () => this.handleResize());

    this.pushSystemChat('欢迎来到 150㎡ 治愈系暖木双层大别墅！点击上方木楼梯可前往二楼，靠近家具按 E 或点击即可互动。');

    // Auto-join if invited via ?room=XXXX URL
    const urlRoom = new URLSearchParams(window.location.search).get('room');
    if (urlRoom) {
      this.toast(`检测到邀请链接，正在加入房间 ${urlRoom.toUpperCase()}...`);
      this.network.joinRoom(urlRoom);
    }

    this.lastTimeMs = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  private setupNetwork(): void {
    this.network = new VillaNetwork({
      onStatusChange: (status) => {
        this.hud?.updateConnection(status, this.localPlayer.floor);
      },
      onPeerConnected: (role) => {
        this.audio.playCelebration();
        this.network.send({ type: 'HELLO', player: this.localPlayer });
        if (role === 'host') {
          // Host automatically pushes persisted notes, paintings, env, lamps, radio, minigames to Guest!
          this.network.send({ type: 'WORLD_SNAPSHOT', world: this.world });
          const outStream = this.audio.getOutgoingMusicStream();
          if (outStream && this.world.radio.trackName) {
            this.network.shareAudioStream(outStream);
          }
          this.pushSystemChat('🟢 伙伴已加入别墅！已自动同步共享便签、画廊画作与房间光影。');
        } else {
          this.pushSystemChat('🟢 已成功连接到房主的大别墅！正在同步房间状态...');
        }
        this.miniGames?.refresh();
      },
      onPeerDisconnected: () => {
        if (this.remotePlayer) {
          this.pushSystemChat(`伙伴「${this.remotePlayer.name}」暂时离开了小屋。`);
        }
        this.remotePlayer = null;
        this.remoteTarget = null;
        this.miniGames?.refresh();
      },
      onRemoteStream: (stream) => {
        this.audio.attachRemoteStream(stream);
        this.toast('🎵 已接通伙伴分享的实时背景音乐流！');
      },
      onPacket: (packet) => this.handlePacket(packet),
    });
  }

  private handlePacket(packet: NetPacket): void {
    switch (packet.type) {
      case 'HELLO':
      case 'PLAYER_STATE': {
        if (!this.remotePlayer) {
          this.remotePlayer = { ...packet.player };
          this.remoteTarget = { x: packet.player.x, y: packet.player.y };
        } else {
          const floorChanged = this.remotePlayer.floor !== packet.player.floor;
          this.remoteTarget = { x: packet.player.x, y: packet.player.y };
          this.remotePlayer = {
            ...packet.player,
            x: floorChanged ? packet.player.x : this.remotePlayer.x,
            y: floorChanged ? packet.player.y : this.remotePlayer.y,
          };
        }
        this.hud.updateFloor(this.localPlayer.floor, this.network.status);
        break;
      }
      case 'WORLD_SNAPSHOT': {
        this.world = { ...packet.world };
        this.audio.applyRadioState(this.world.radio);
        this.persistLocalSave();
        this.miniGames.refresh();
        this.featureModals.refreshIfOpen();
        this.toast('✨ 已同步房主的小屋便签、二楼画作与光影！');
        break;
      }
      case 'CHAT': {
        this.hud.appendChatMessage(packet.message);
        if (this.remotePlayer && !packet.message.system) {
          this.remotePlayer.bubbleText = packet.message.text;
          this.remotePlayer.bubbleUntil = Date.now() + 6500;
        }
        if (!packet.message.system) {
          this.checkPictionaryChatGuess(packet.message.text, packet.message.senderName, false);
        }
        break;
      }
      case 'EMOTE': {
        if (this.remotePlayer) {
          this.remotePlayer.emote = packet.emote;
          this.remotePlayer.emoteUntil = Date.now() + 3600;
        }
        break;
      }
      case 'ENV_UPDATE': {
        this.world.timeOfDay = packet.timeOfDay;
        this.world.weather = packet.weather;
        this.persistLocalSave();
        this.featureModals.refreshIfOpen();
        break;
      }
      case 'LAMPS_UPDATE': {
        this.world.bedsideLamps = { ...packet.bedsideLamps };
        this.persistLocalSave();
        break;
      }
      case 'TABLE_ITEMS': {
        this.world.tableItems = packet.tableItems;
        break;
      }
      case 'NOTES_UPDATE': {
        this.world.notes = packet.notes;
        this.persistLocalSave();
        this.featureModals.refreshIfOpen();
        break;
      }
      case 'PAINTINGS_UPDATE': {
        this.world.paintings = packet.paintings;
        this.persistLocalSave();
        this.featureModals.refreshIfOpen();
        break;
      }
      case 'RADIO_UPDATE': {
        this.world.radio = { ...packet.radio };
        this.audio.applyRadioState(this.world.radio);
        this.featureModals.refreshIfOpen();
        break;
      }
      case 'GOMOKU_UPDATE': {
        this.world.gomoku = packet.gomoku;
        this.audio.playPop(500);
        if (packet.gomoku.winner === 1 || packet.gomoku.winner === 2) {
          this.audio.playCelebration();
          this.renderer.spawnBurst(14.1, 13.8, 'confetti', 18);
        }
        this.miniGames.refresh();
        break;
      }
      case 'PICTIONARY_UPDATE': {
        const wasEnd = this.world.pictionary.phase === 'round_end';
        this.world.pictionary = packet.pictionary;
        if (!wasEnd && packet.pictionary.phase === 'round_end' && packet.pictionary.winnerName) {
          this.audio.playCelebration();
          this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'confetti', 24);
        }
        this.miniGames.refresh();
        break;
      }
      case 'PICTIONARY_PIXEL': {
        this.world.pictionary.pixels[packet.index] = packet.color;
        this.miniGames.refresh();
        break;
      }
      case 'CAT_PET': {
        this.world.catLastPetAt = packet.at;
        this.audio.playCatPurr();
        if (this.localPlayer.floor === 1) {
          this.renderer.spawnBurst(19.3, 4.3, 'heart', 7);
        }
        this.toast(`🧡 ${packet.byName} 摸了摸窗边的小橘猫，橘猫开心地打呼噜～`);
        break;
      }
    }
  }

  private setupModalsAndHud(): void {
    this.hud = new VillaHud(document.getElementById('hud-root')!, {
      onSendChat: (text) => this.sendChat(text),
      onEmote: (emote) => this.triggerEmote(emote),
      onPrimaryAction: () => this.triggerPrimaryAction(),
      onToggleOutfit: () => {
        this.localPlayer.outfit = this.localPlayer.outfit === 'milo' ? 'lin' : 'milo';
        this.persistLocalSave();
        this.syncPlayerNow();
        this.toast(this.localPlayer.outfit === 'milo' ? '👕 已换上「燕麦暖阳 · Milo」穿搭' : '👗 已换上「青瓷微风 · Lin」穿搭');
      },
      onChangeNickname: (name) => {
        this.localPlayer.name = name;
        this.persistLocalSave();
        this.syncPlayerNow();
      },
      onSelectOutfit: (outfit) => {
        this.localPlayer.outfit = outfit;
        this.persistLocalSave();
        this.syncPlayerNow();
      },
      onCreateRoom: (custom) => {
        const code = this.network.createRoom(custom);
        this.toast(`🏠 正在创建房间 ${code}...`);
      },
      onJoinRoom: (code) => {
        this.network.joinRoom(code);
      },
      onDisconnectRoom: () => {
        this.network.disconnect();
        this.toast('已回到单人漫游模式');
      },
      onExportSave: () => {
        const json = exportSaveJson(this.buildSaveObject());
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `villa-150-save-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
        this.toast('💾 已导出 JSON 存档！');
      },
      onImportSaveFile: async (file) => {
        try {
          const text = await file.text();
          const imported = importSaveJson(text);
          this.localPlayer.name = imported.nickname;
          this.localPlayer.outfit = imported.outfit;
          this.world.timeOfDay = imported.timeOfDay;
          this.world.weather = imported.weather;
          this.world.bedsideLamps = imported.bedsideLamps;
          this.world.notes = imported.notes;
          this.world.paintings = imported.paintings;
          savePersistedState(imported);
          this.syncPlayerNow();
          this.network.send({ type: 'WORLD_SNAPSHOT', world: this.world });
          this.hud.closeRoomModal();
          this.toast('✅ 存档导入成功并已同步到小屋！');
        } catch (err) {
          this.toast(`导入失败：${(err as Error).message}`);
        }
      },
      onJoystickMove: (dx, dy) => {
        this.joyVec.x = dx;
        this.joyVec.y = dy;
      },
      onToast: (msg) => this.toast(msg),
      getPlayerProfile: () => ({ name: this.localPlayer.name, outfit: this.localPlayer.outfit }),
      getConnectionStatus: () => this.network.status,
    });

    this.miniGames = new MiniGamesModal({
      getRole: () => this.network.getRole(),
      getLocalName: () => this.localPlayer.name,
      getGomoku: () => this.world.gomoku,
      getPictionary: () => this.world.pictionary,
      onGomokuChange: (next) => {
        this.world.gomoku = next;
        this.network.send({ type: 'GOMOKU_UPDATE', gomoku: next });
        if (next.winner === 1 || next.winner === 2) {
          this.audio.playCelebration();
          this.renderer.spawnBurst(14.1, 13.8, 'confetti', 20);
          this.pushSystemChat(`🎉 五子棋对局结束：${next.winner === 1 ? '黑棋（房主）' : '白棋（访客）'} 获胜！`, true);
        }
        this.miniGames.refresh();
      },
      onPictionaryChange: (next) => {
        this.world.pictionary = next;
        this.network.send({ type: 'PICTIONARY_UPDATE', pictionary: next });
        this.miniGames.refresh();
      },
      onPictionaryPixel: (index, color) => {
        this.world.pictionary.pixels[index] = color;
        this.network.send({ type: 'PICTIONARY_PIXEL', index, color });
        this.miniGames.refresh();
      },
      onSendChatGuess: (text) => this.sendChat(text),
      onCollectPainting: (painting) => this.addPaintingToGallery(painting),
      onToast: (msg) => this.toast(msg),
      onPlayPop: (pitch) => this.audio.playPop(pitch),
    });

    this.featureModals = new VillaFeatureModals({
      getLocalName: () => this.localPlayer.name,
      getRadio: () => this.world.radio,
      getNotes: () => this.world.notes,
      getPaintings: () => this.world.paintings,
      getEnv: () => ({ timeOfDay: this.world.timeOfDay, weather: this.world.weather }),
      onRadioChange: (next) => {
        this.world.radio = next;
        this.audio.applyRadioState(next);
        this.network.send({ type: 'RADIO_UPDATE', radio: next });
      },
      onImportAudioFile: async (file) => {
        try {
          const stream = await this.audio.loadLocalAudioFile(file);
          this.world.radio = {
            ...this.world.radio,
            trackName: file.name,
            trackPlaying: true,
            sharedBy: this.localPlayer.name,
            masterMute: false,
          };
          this.audio.applyRadioState(this.world.radio);
          this.network.send({ type: 'RADIO_UPDATE', radio: this.world.radio });
          const sent = this.network.shareAudioStream(stream);
          this.toast(
            sent
              ? `🎵 正在播放《${file.name}》并已通过 WebRTC 同步给伙伴！`
              : `🎵 正在播放《${file.name}》（联机后将自动分享给伙伴）`
          );
        } catch {
          this.toast('音频解码失败，请确认选择的是有效 MP3 / WAV / OGG 文件');
        }
      },
      onToggleTrackPlay: () => {
        const nextPlaying = !this.world.radio.trackPlaying;
        this.audio.setLocalTrackPlaying(nextPlaying);
        this.world.radio = { ...this.world.radio, trackPlaying: nextPlaying };
        this.network.send({ type: 'RADIO_UPDATE', radio: this.world.radio });
      },
      onAddNote: (text, color) => {
        const note: StickyNote = {
          id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          text,
          color,
          author: this.localPlayer.name,
          createdAt: Date.now(),
        };
        this.world.notes = [note, ...this.world.notes].slice(0, 40);
        this.persistLocalSave();
        this.network.send({ type: 'NOTES_UPDATE', notes: this.world.notes });
        this.audio.playPop(640);
        this.toast('📌 已贴上冰箱共享便签墙！');
      },
      onDeleteNote: (id) => {
        this.world.notes = this.world.notes.filter((n) => n.id !== id);
        this.persistLocalSave();
        this.network.send({ type: 'NOTES_UPDATE', notes: this.world.notes });
      },
      onSaveStudioPainting: (painting) => this.addPaintingToGallery(painting),
      onDeletePainting: (id) => {
        this.world.paintings = this.world.paintings.filter((p) => p.id !== id);
        this.persistLocalSave();
        this.network.send({ type: 'PAINTINGS_UPDATE', paintings: this.world.paintings });
        this.toast('已从二楼相框墙取下画作');
      },
      onEnvChange: (timeOfDay, weather) => {
        this.world.timeOfDay = timeOfDay;
        this.world.weather = weather;
        this.persistLocalSave();
        this.network.send({ type: 'ENV_UPDATE', timeOfDay, weather });
        const todLabel = timeOfDay === 'day' ? '暖阳白天' : timeOfDay === 'dusk' ? '橘色黄昏' : '星夜月光';
        const wLabel = weather === 'clear' ? '晴朗' : weather === 'rain' ? '细雨' : '轻雪';
        this.toast(`🌤️ 已切换为「${todLabel} · ${wLabel}」`);
      },
      onPageTurnSfx: () => this.audio.triggerPageRustle(0.32),
      onToast: (msg) => this.toast(msg),
    });

    this.hud.updateConnection(this.network.status, this.localPlayer.floor);
  }

  private setupInputListeners(): void {
    window.addEventListener('keydown', (e) => {
      const target = e.target as HTMLElement | null;
      const inInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');

      if (e.key === 'Escape') {
        if (this.miniGames.openState) this.miniGames.close();
        else if (this.featureModals.openState) this.featureModals.close();
        else if (this.hud.roomModalOpen) this.hud.closeRoomModal();
        else if (this.hud.isChatFocused()) (document.activeElement as HTMLElement)?.blur();
        return;
      }

      if (e.key === 'Enter' && !inInput && !this.anyModalOpen()) {
        e.preventDefault();
        this.hud.focusChat();
        return;
      }

      if (inInput || this.anyModalOpen()) return;

      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        e.preventDefault();
        if (this.localPlayer.seatId) {
          this.standUpIfSeated();
          this.audio.playPop(460);
          return;
        }
        this.keys.add(k);
        this.clickTarget = null;
      } else if (k === 'e' || e.key === ' ') {
        e.preventDefault();
        this.triggerPrimaryAction();
      } else if (k >= '1' && k <= '5') {
        this.triggerEmote(EMOTE_KEYS[Number(k) - 1]);
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
    });

    // Mouse wheel smooth camera zoom
    this.canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.anyModalOpen()) return;
        e.preventDefault();
        const factor = e.deltaY > 0 ? 0.92 : 1.08;
        this.renderer.zoom = Math.max(1.2, Math.min(2.6, this.renderer.zoom * factor));
      },
      { passive: false }
    );

    // Click on 2.5D canvas to interact with furniture OR walk to floor tile!
    this.canvas.addEventListener('click', (e) => {
      if (this.anyModalOpen() || this.floorTransition.active) return;
      const iso = this.renderer.screenToWorldIso(e.clientX, e.clientY, this.canvas);
      const tile = isoToTile(iso.x, iso.y);
      const map = getFloorMap(this.localPlayer.floor);

      // Check if user clicked on an interactive furniture item
      let clickedFurn: FurnitureInstance | null = null;
      let bestDist = 2.0;
      for (const f of map.furniture) {
        if (!f.interaction) continue;
        const d = Math.hypot(tile.x - f.x, tile.y - f.y);
        if (d < bestDist) {
          bestDist = d;
          clickedFurn = f;
        }
      }

      if (clickedFurn) {
        const playerDist = Math.hypot(this.localPlayer.x - clickedFurn.x, this.localPlayer.y - clickedFurn.y);
        if (playerDist <= (clickedFurn.interactionRadius ?? 2.8) + 1.4) {
          this.interactWith(clickedFurn);
          return;
        }
        // Auto-walk toward the clicked furniture and interact upon arrival!
        this.standUpIfSeated();
        this.clickTarget = { x: clickedFurn.x, y: clickedFurn.y, autoInteractId: clickedFurn.id };
        return;
      }

      // Otherwise walk to clicked floor tile
      if (
        tile.x >= map.bounds.minX &&
        tile.x <= map.bounds.maxX &&
        tile.y >= map.bounds.minY &&
        tile.y <= map.bounds.maxY
      ) {
        this.standUpIfSeated();
        this.clickTarget = { x: tile.x, y: tile.y };
      }
    });
  }

  private anyModalOpen(): boolean {
    return this.miniGames.openState || this.featureModals.openState || this.hud.roomModalOpen;
  }

  private handleResize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(window.innerWidth * dpr);
    this.canvas.height = Math.round(window.innerHeight * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /**
   * CRITICAL SAFETY RULE:
   * On the very first frame of standing up from any sofa/chair/bed, immediately snap
   * character to guaranteed collision-free `exitPos` before resuming movement!
   */
  private standUpIfSeated(): boolean {
    if (!this.localPlayer.seatId) return false;
    const found = findSeatById(this.localPlayer.seatId);
    if (found) {
      this.localPlayer.x = found.seat.exitPos.x;
      this.localPlayer.y = found.seat.exitPos.y;
    }
    this.localPlayer.seatId = null;
    this.localPlayer.pose = 'idle';
    this.syncPlayerNow();
    return true;
  }

  private triggerPrimaryAction(): void {
    if (this.floorTransition.active) return;
    if (this.localPlayer.seatId) {
      this.standUpIfSeated();
      this.audio.playPop(460);
      return;
    }
    if (this.nearestFurniture) {
      this.interactWith(this.nearestFurniture);
    } else {
      this.toast('靠近家具、橘猫、茶几或楼梯再按 E 互动吧～');
    }
  }

  private interactWith(furn: FurnitureInstance): void {
    switch (furn.interaction) {
      case 'stairs_up':
        this.startFloorTransition(2);
        break;
      case 'stairs_down':
        this.startFloorTransition(1);
        break;
      case 'radio':
        this.featureModals.openRadio();
        break;
      case 'minigames':
        this.miniGames.open();
        break;
      case 'fridge':
        this.featureModals.openFridge();
        break;
      case 'window':
        this.featureModals.openWindowControl();
        break;
      case 'bookshelf':
        this.featureModals.openBookshelf();
        break;
      case 'easel':
        this.featureModals.openFreeEasel();
        break;
      case 'gallery_slot':
        this.featureModals.openGallerySlot(furn.galleryIndex ?? 0);
        break;
      case 'cat': {
        this.world.catLastPetAt = Date.now();
        this.audio.playCatPurr();
        this.renderer.spawnBurst(furn.x, furn.y, 'heart', 8);
        this.localPlayer.bubbleText = '乖橘猫，摸摸头～ 🧡';
        this.localPlayer.bubbleUntil = Date.now() + 3400;
        this.network.send({ type: 'CAT_PET', byName: this.localPlayer.name, at: this.world.catLastPetAt });
        this.syncPlayerNow();
        this.toast('🐱 橘猫眯起眼睛蹭了蹭你的手心，冒出一串爱心！');
        break;
      }
      case 'coffee_maker': {
        this.localPlayer.heldItem = 'coffee';
        this.audio.playPop(680);
        this.syncPlayerNow();
        this.toast('☕ 冲好了一杯热拿铁！走到餐桌按 E 可放下供伙伴享用～');
        break;
      }
      case 'cake_counter': {
        this.localPlayer.heldItem = 'cake';
        this.audio.playPop(740);
        this.syncPlayerNow();
        this.toast('🍰 做好了一块草莓蛋糕！走到餐桌按 E 可放下供伙伴享用～');
        break;
      }
      case 'dining_table': {
        if (this.localPlayer.heldItem !== 'none') {
          const item = this.localPlayer.heldItem;
          const usedSlots = new Set(this.world.tableItems.map((t) => t.slotIndex));
          let slotIndex = 0;
          for (let i = 0; i < 3; i++) {
            if (!usedSlots.has(i)) {
              slotIndex = i;
              break;
            }
          }
          const nextItems = [
            ...this.world.tableItems.filter((t) => t.slotIndex !== slotIndex),
            { slotIndex, item, placedBy: this.localPlayer.name, placedAt: Date.now() },
          ];
          this.world.tableItems = nextItems;
          this.localPlayer.heldItem = 'none';
          this.audio.playPop(560);
          this.network.send({ type: 'TABLE_ITEMS', tableItems: nextItems });
          this.syncPlayerNow();
          this.toast(item === 'coffee' ? '☕ 已把热拿铁端上餐桌！' : '🍰 已把草莓蛋糕放到餐桌上！');
        } else if (this.world.tableItems.length > 0) {
          const enjoyed = this.world.tableItems[this.world.tableItems.length - 1];
          this.world.tableItems = this.world.tableItems.slice(0, -1);
          this.audio.playCelebration();
          this.renderer.spawnBurst(furn.x, furn.y, 'heart', 6);
          this.network.send({ type: 'TABLE_ITEMS', tableItems: this.world.tableItems });
          const itemText = enjoyed.item === 'coffee' ? '热拿铁 ☕' : '草莓蛋糕 🍰';
          const msg = `${this.localPlayer.name} 享用了 ${enjoyed.placedBy} 准备的${itemText}，好幸福！`;
          this.pushSystemChat(msg);
          this.network.send({
            type: 'CHAT',
            message: { id: `sys-${Date.now()}`, senderId: 'sys', senderName: '系统', text: msg, timestamp: Date.now(), system: true },
          });
        } else {
          this.toast('餐桌空空的，去旁边厨房冲杯咖啡或做块蛋糕端过来吧 ☕🍰');
        }
        break;
      }
      case 'lamp_left': {
        this.world.bedsideLamps.left = !this.world.bedsideLamps.left;
        this.audio.playPop(this.world.bedsideLamps.left ? 700 : 420);
        this.persistLocalSave();
        this.network.send({ type: 'LAMPS_UPDATE', bedsideLamps: this.world.bedsideLamps });
        this.toast(this.world.bedsideLamps.left ? '💡 左侧床头灯已点亮' : '🌙 左侧床头灯已关闭');
        break;
      }
      case 'lamp_right': {
        this.world.bedsideLamps.right = !this.world.bedsideLamps.right;
        this.audio.playPop(this.world.bedsideLamps.right ? 700 : 420);
        this.persistLocalSave();
        this.network.send({ type: 'LAMPS_UPDATE', bedsideLamps: this.world.bedsideLamps });
        this.toast(this.world.bedsideLamps.right ? '💡 右侧床头灯已点亮' : '🌙 右侧床头灯已关闭');
        break;
      }
      case 'seat':
      case 'bed': {
        if (!furn.seats || furn.seats.length === 0) return;
        // Pick first seat not occupied by partner
        const occupiedSeatId =
          this.remotePlayer && this.remotePlayer.floor === this.localPlayer.floor
            ? this.remotePlayer.seatId
            : null;
        const available = furn.seats.filter((s) => s.id !== occupiedSeatId);
        if (available.length === 0) {
          this.toast('这个位置已经被伙伴占啦～');
          return;
        }
        // Choose closest available seat
        available.sort(
          (a, b) =>
            Math.hypot(a.seatPos.x - this.localPlayer.x, a.seatPos.y - this.localPlayer.y) -
            Math.hypot(b.seatPos.x - this.localPlayer.x, b.seatPos.y - this.localPlayer.y)
        );
        const chosen = available[0];
        this.clickTarget = null;
        this.localPlayer.seatId = chosen.id;
        this.localPlayer.x = chosen.seatPos.x;
        this.localPlayer.y = chosen.seatPos.y;
        this.localPlayer.dir = chosen.dir;
        this.localPlayer.pose = chosen.kind === 'sleep' ? 'sleep' : 'sit';
        this.audio.playPop(520);
        this.syncPlayerNow();
        this.toast(
          chosen.kind === 'sleep'
            ? `🛏️ 已钻进被窝（${chosen.label}），按任意方向键或 E 安全起身`
            : `🛋️ 已坐下（${chosen.label}），按任意方向键或 E 起身`
        );
        break;
      }
    }
  }

  private startFloorTransition(targetFloor: FloorId): void {
    if (this.floorTransition.active || this.localPlayer.floor === targetFloor) return;
    this.standUpIfSeated();
    this.clickTarget = null;
    this.audio.playPop(targetFloor === 2 ? 660 : 480);
    this.floorTransition = { active: true, phase: 'out', targetFloor };
  }

  private sendChat(text: string): void {
    const msg: ChatMessage = {
      id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      senderId: this.localPlayer.id,
      senderName: this.localPlayer.name,
      text,
      timestamp: Date.now(),
    };
    this.localPlayer.bubbleText = text;
    this.localPlayer.bubbleUntil = Date.now() + 6500;
    this.hud.appendChatMessage(msg);
    this.network.send({ type: 'CHAT', message: msg });
    this.syncPlayerNow();
    this.checkPictionaryChatGuess(text, this.localPlayer.name, true);
  }

  private checkPictionaryChatGuess(text: string, senderName: string, isLocalSender: boolean): void {
    const pic = this.world.pictionary;
    if (pic.phase !== 'drawing' || !pic.word) return;
    const role = this.network.getRole();
    // In online mode, prevent drawer from guessing their own word
    const senderIsDrawer =
      role !== 'solo' &&
      ((isLocalSender && pic.drawerRole === role) || (!isLocalSender && pic.drawerRole !== role));
    if (senderIsDrawer) return;

    const cleanGuess = text.trim().toLowerCase();
    const cleanTarget = pic.word.trim().toLowerCase();
    if (!cleanTarget) return;

    if (cleanGuess === cleanTarget || cleanGuess.includes(cleanTarget)) {
      const winnerIsHost =
        (isLocalSender && role === 'host') || (!isLocalSender && role === 'guest') || role === 'solo';
      const nextScores = {
        host: pic.scores.host + (winnerIsHost ? 1 : 0),
        guest: pic.scores.guest + (!winnerIsHost ? 1 : 0),
      };
      const updated = {
        ...pic,
        phase: 'round_end' as const,
        winnerName: senderName,
        scores: nextScores,
      };
      this.world.pictionary = updated;
      this.network.send({ type: 'PICTIONARY_UPDATE', pictionary: updated });
      this.miniGames.refresh();
      this.audio.playCelebration();
      this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'confetti', 28);
      this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'heart', 8);
      this.pushSystemChat(`🎉 猜词成功！${senderName} 猜中了「${pic.word}」！快把这幅画收藏到二楼相框墙吧！`, true);
    }
  }

  private addPaintingToGallery(painting: Painting): void {
    // Keep newest 6 featured on wall (up to 12 in storage)
    this.world.paintings = [painting, ...this.world.paintings].slice(0, 12);
    this.persistLocalSave();
    this.network.send({ type: 'PAINTINGS_UPDATE', paintings: this.world.paintings });
    this.audio.playCelebration();
    this.toast(`🖼️ 《${painting.title}》已装裱挂上二楼走廊相框墙！`);
  }

  private triggerEmote(emote: EmoteId): void {
    this.localPlayer.emote = emote;
    this.localPlayer.emoteUntil = Date.now() + 3600;
    this.audio.playPop(600);
    this.network.send({ type: 'EMOTE', emote });
    this.syncPlayerNow();
  }

  private pushSystemChat(text: string, celebration = false): void {
    this.hud.appendChatMessage({
      id: `sys-${Date.now()}-${Math.random()}`,
      senderId: 'system',
      senderName: '系统',
      text,
      timestamp: Date.now(),
      system: true,
      celebration,
    });
  }

  private toast(msg: string): void {
    const host = document.getElementById('toast-container')!;
    const el = document.createElement('div');
    el.className = 'toast-item';
    el.textContent = msg;
    host.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s';
      setTimeout(() => el.remove(), 260);
    }, 2800);
  }

  private buildSaveObject() {
    return {
      version: 1,
      nickname: this.localPlayer.name,
      outfit: this.localPlayer.outfit,
      timeOfDay: this.world.timeOfDay,
      weather: this.world.weather,
      bedsideLamps: { ...this.world.bedsideLamps },
      notes: this.world.notes,
      paintings: this.world.paintings,
    };
  }

  private persistLocalSave(): void {
    savePersistedState(this.buildSaveObject());
  }

  private syncPlayerNow(): void {
    this.network.send({ type: 'PLAYER_STATE', player: this.localPlayer });
  }

  private update(dt: number, timeSec: number): void {
    // 1. Handle smooth fade transition between 1F and 2F
    if (this.floorTransition.active) {
      if (this.floorTransition.phase === 'out') {
        this.renderer.fadeAlpha += dt * 4.5;
        if (this.renderer.fadeAlpha >= 1) {
          this.renderer.fadeAlpha = 1;
          const destMap = getFloorMap(this.floorTransition.targetFloor);
          this.localPlayer.floor = this.floorTransition.targetFloor;
          this.localPlayer.x = destMap.stairsArrivalPos.x;
          this.localPlayer.y = destMap.stairsArrivalPos.y;
          this.localPlayer.dir = 'SE';
          this.localPlayer.pose = 'idle';
          this.renderer.snapCameraTo(this.localPlayer);
          this.hud.updateFloor(this.localPlayer.floor, this.network.status);
          this.syncPlayerNow();
          this.toast(this.localPlayer.floor === 2 ? '🏡 已到达二楼：主卧、画廊与观景大阳台' : '🏠 已回到一楼：客厅、厨房与落地窗');
          this.floorTransition.phase = 'in';
        }
      } else {
        this.renderer.fadeAlpha -= dt * 3.8;
        if (this.renderer.fadeAlpha <= 0) {
          this.renderer.fadeAlpha = 0;
          this.floorTransition.active = false;
        }
      }
      return;
    }

    // 2. Read directional input (keyboard + mobile virtual joystick)
    let sx = this.joyVec.x;
    let sy = this.joyVec.y;
    if (!this.anyModalOpen() && !this.hud.isChatFocused()) {
      if (this.keys.has('w') || this.keys.has('arrowup')) sy -= 1;
      if (this.keys.has('s') || this.keys.has('arrowdown')) sy += 1;
      if (this.keys.has('a') || this.keys.has('arrowleft')) sx -= 1;
      if (this.keys.has('d') || this.keys.has('arrowright')) sx += 1;
    }

    const hasManualInput = Math.hypot(sx, sy) > 0.12;
    const map = getFloorMap(this.localPlayer.floor);
    const colliders = getFloorColliders(this.localPlayer.floor);

    if (hasManualInput) {
      // First frame of movement while seated/sleeping -> immediately teleport safely to exitPos!
      if (this.localPlayer.seatId) {
        this.standUpIfSeated();
        return; // Wait next frame to resume smooth walking from safe exitPos!
      }
      const delta = screenDirToTileDelta(sx, sy);
      const nextX = this.localPlayer.x + delta.x * PLAYER_SPEED * dt;
      const nextY = this.localPlayer.y + delta.y * PLAYER_SPEED * dt;
      const resolved = resolveSlideMovement(
        this.localPlayer.x,
        this.localPlayer.y,
        nextX,
        nextY,
        PLAYER_RADIUS,
        colliders,
        map.bounds
      );
      this.localPlayer.x = resolved.x;
      this.localPlayer.y = resolved.y;
      this.localPlayer.dir = screenVecToDir8(sx, sy, this.localPlayer.dir);
      this.localPlayer.pose = 'walk';
      this.localPlayer.walkPhase = (this.localPlayer.walkPhase + dt * 7.5) % 4;
    } else if (this.clickTarget && !this.localPlayer.seatId) {
      const dx = this.clickTarget.x - this.localPlayer.x;
      const dy = this.clickTarget.y - this.localPlayer.y;
      const dist = Math.hypot(dx, dy);
      const stopDist = this.clickTarget.autoInteractId ? 2.1 : 0.18;
      if (dist <= stopDist) {
        const autoId = this.clickTarget.autoInteractId;
        this.clickTarget = null;
        this.localPlayer.pose = 'idle';
        if (autoId) {
          const furn = map.furniture.find((f) => f.id === autoId);
          if (furn) this.interactWith(furn);
        }
      } else {
        const step = Math.min(dist, PLAYER_SPEED * dt);
        const nextX = this.localPlayer.x + (dx / dist) * step;
        const nextY = this.localPlayer.y + (dy / dist) * step;
        const resolved = resolveSlideMovement(
          this.localPlayer.x,
          this.localPlayer.y,
          nextX,
          nextY,
          PLAYER_RADIUS,
          colliders,
          map.bounds
        );
        const moved = Math.hypot(resolved.x - this.localPlayer.x, resolved.y - this.localPlayer.y);
        if (moved < 0.005) {
          this.clickTarget = null;
          this.localPlayer.pose = 'idle';
        } else {
          this.localPlayer.x = resolved.x;
          this.localPlayer.y = resolved.y;
          const isoDx = dx - dy;
          const isoDy = (dx + dy) * 0.5;
          this.localPlayer.dir = screenVecToDir8(isoDx, isoDy, this.localPlayer.dir);
          this.localPlayer.pose = 'walk';
          this.localPlayer.walkPhase = (this.localPlayer.walkPhase + dt * 7.5) % 4;
        }
      }
    } else if (!this.localPlayer.seatId) {
      this.localPlayer.pose = 'idle';
    }

    // 3. Smoothly interpolate remote partner position
    if (this.remotePlayer && this.remoteTarget) {
      const k = 1 - Math.exp(-12 * dt);
      this.remotePlayer.x += (this.remoteTarget.x - this.remotePlayer.x) * k;
      this.remotePlayer.y += (this.remoteTarget.y - this.remotePlayer.y) * k;
      if (this.remotePlayer.pose === 'walk') {
        this.remotePlayer.walkPhase = (this.remotePlayer.walkPhase + dt * 7.5) % 4;
      }
    }

    // 4. Find nearest interactive furniture for highlight & primary action button
    let nearest: FurnitureInstance | null = null;
    let bestD = Infinity;
    for (const f of map.furniture) {
      if (!f.interaction) continue;
      const d = Math.hypot(this.localPlayer.x - f.x, this.localPlayer.y - f.y);
      const maxR = f.interactionRadius ?? 2.6;
      if (d <= maxR && d < bestD) {
        bestD = d;
        nearest = f;
      }
    }
    this.nearestFurniture = nearest;

    if (this.localPlayer.seatId) {
      const label = this.localPlayer.pose === 'sleep' ? '🛏️ 起床 (E)' : '🛋️ 起身 (E)';
      this.hud.updateActionButton(label, this.localPlayer.heldItem);
    } else if (nearest) {
      const short = nearest.label.split('（')[0];
      this.hud.updateActionButton(`✨ ${short} (E)`, this.localPlayer.heldItem);
    } else {
      this.hud.updateActionButton('✨ 交互 (E)', this.localPlayer.heldItem);
    }

    // 5. Camera smooth follow & particles
    this.renderer.updateCamera(this.localPlayer, dt, window.innerWidth);
    const activePlayers = this.remotePlayer ? [this.localPlayer, this.remotePlayer] : [this.localPlayer];
    this.renderer.updateParticles(dt, timeSec, activePlayers, this.localPlayer.floor);

    // 6. Throttled state sync to PeerJS partner (~18 Hz while moving, ~2 Hz idle)
    const now = performance.now();
    const interval = this.localPlayer.pose === 'walk' ? 55 : 420;
    if (this.network.isConnected() && now - this.lastNetSyncAt > interval) {
      this.lastNetSyncAt = now;
      this.syncPlayerNow();
    }
  }

  private loop(nowMs: number): void {
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastTimeMs) / 1000));
    this.lastTimeMs = nowMs;
    const timeSec = nowMs / 1000;

    this.update(dt, timeSec);
    this.renderer.render(
      this.ctx,
      window.innerWidth,
      window.innerHeight,
      timeSec,
      this.localPlayer.floor,
      this.localPlayer,
      this.remotePlayer,
      this.world,
      this.localPlayer.seatId ? null : this.nearestFurniture
    );

    requestAnimationFrame((t) => this.loop(t));
  }
}

const app = new VillaApp();
void app.init();
