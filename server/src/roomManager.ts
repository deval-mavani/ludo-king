import crypto from 'node:crypto';
import { COLOR_PALETTES, getSeatsConfig } from '../../shared/board.js';
import {
  applyMove,
  createInitialGameState,
  rollDice,
} from '../../shared/engine.js';
import type { RoomActionResult } from '../../shared/socketEvents.js';
import type {
  BoardType,
  LobbySeat,
  PlayerColor,
  RoomState,
  RoomSummary,
} from '../../shared/types.js';
import { chooseBotToken } from './botAi.js';
import {
  MemoryRoomStore,
  type RoomStore,
  type StoredRoom,
} from './roomStore.js';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function normalizeCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function generateRandomCode(): string {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += CODE_ALPHABET[crypto.randomInt(0, CODE_ALPHABET.length)];
  }
  return code;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class RoomManager {
  private store: RoomStore;
  private onRoomUpdated: (room: RoomState) => void;
  private onRoomsListChanged: (summaries: RoomSummary[]) => void;
  private activeBotLoops = new Set<string>();

  constructor(
    onRoomUpdated: (room: RoomState) => void,
    onRoomsListChanged: (summaries: RoomSummary[]) => void,
    store: RoomStore = new MemoryRoomStore()
  ) {
    this.store = store;
    this.onRoomUpdated = onRoomUpdated;
    this.onRoomsListChanged = onRoomsListChanged;
  }

  public async getSummaries(): Promise<RoomSummary[]> {
    return this.store.getWaitingSummaries();
  }

  public async createRoom(
    params: {
      playerName: string;
      maxPlayers: 2 | 3 | 4 | 5 | 6;
      boardType: BoardType;
      playerId: string;
    },
    socketId: string
  ): Promise<RoomActionResult> {
    const cleanName = params.playerName.trim().slice(0, 18) || 'Player 1';
    const effectiveBoardType: BoardType =
      params.maxPlayers >= 5 ? '6p' : params.boardType;

    let code = generateRandomCode();
    for (let attempt = 0; attempt < 10; attempt++) {
      const existing = await this.store.getRoom(code);
      if (!existing) break;
      code = generateRandomCode();
    }

    const seatsConfig = getSeatsConfig(params.maxPlayers, effectiveBoardType);
    const seats: LobbySeat[] = seatsConfig.map((cfg, idx) => ({
      armIndex: cfg.armIndex,
      color: cfg.color,
      playerId: idx === 0 ? params.playerId : null,
      name: idx === 0 ? cleanName : null,
      isBot: false,
      connected: idx === 0,
      ready: idx === 0,
    }));

    const roomState: RoomState = {
      code,
      hostId: params.playerId,
      maxPlayers: params.maxPlayers,
      boardType: effectiveBoardType,
      status: 'waiting',
      seats,
      game: null,
    };

    const stored: StoredRoom = {
      state: roomState,
      createdAt: Date.now(),
    };

    await this.store.saveRoom(stored);
    await this.store.setSocketBinding(socketId, code, params.playerId);
    this.onRoomsListChanged(await this.store.getWaitingSummaries());

    return { ok: true, room: roomState };
  }

  public async joinRoom(
    params: { code: string; playerName: string; playerId: string },
    socketId: string
  ): Promise<RoomActionResult> {
    const normalizedCode = normalizeCode(params.code);
    if (!normalizedCode) {
      return { ok: false, error: 'Please enter a valid room code.' };
    }

    const result = await this.store.withRoomLock<RoomActionResult>(
      normalizedCode,
      async () => {
        const stored = await this.store.getRoom(normalizedCode);
        if (!stored) {
          return { ok: false, error: `Room "${normalizedCode}" not found.` };
        }

        const cleanName = params.playerName.trim().slice(0, 18) || 'Player';
        const { state } = stored;

        // Reconnect existing playerId
        const existingSeat = state.seats.find(
          (s) => s.playerId === params.playerId
        );
        if (existingSeat) {
          existingSeat.connected = true;
          if (state.game) {
            state.game = {
              ...state.game,
              players: state.game.players.map((p) =>
                p.id === params.playerId ? { ...p, connected: true } : p
              ),
            };
          }
          await this.store.saveRoom(stored);
          await this.store.setSocketBinding(
            socketId,
            normalizedCode,
            params.playerId
          );
          this.onRoomUpdated(state);
          return { ok: true, room: state };
        }

        if (state.status !== 'waiting') {
          return { ok: false, error: 'Game has already started in this room.' };
        }

        const openSeat = state.seats.find((s) => s.playerId === null);
        if (!openSeat) {
          return { ok: false, error: 'Room is full.' };
        }

        openSeat.playerId = params.playerId;
        openSeat.name = cleanName;
        openSeat.isBot = false;
        openSeat.connected = true;
        openSeat.ready = true;

        await this.store.saveRoom(stored);
        await this.store.setSocketBinding(
          socketId,
          normalizedCode,
          params.playerId
        );
        this.onRoomUpdated(state);
        return { ok: true, room: state };
      }
    );

    if (result.ok) {
      this.onRoomsListChanged(await this.store.getWaitingSummaries());
    }
    return result;
  }

  public async leaveRoom(
    code: string,
    playerId: string,
    socketId?: string
  ): Promise<void> {
    const normalized = normalizeCode(code);
    if (!normalized) return;

    if (socketId) {
      await this.store.deleteSocketBinding(socketId);
    }

    let listChanged = false;
    await this.store.withRoomLock(normalized, async () => {
      const stored = await this.store.getRoom(normalized);
      if (!stored) return;

      const { state } = stored;
      const seat = state.seats.find((s) => s.playerId === playerId);
      if (!seat) return;

      if (state.status === 'waiting') {
        seat.playerId = null;
        seat.name = null;
        seat.connected = false;
        seat.ready = false;

        const remainingHumans = state.seats.filter(
          (s) => s.playerId !== null && !s.isBot
        );
        if (remainingHumans.length === 0) {
          await this.store.deleteRoom(state.code);
          listChanged = true;
          return;
        }

        if (state.hostId === playerId) {
          state.hostId = remainingHumans[0].playerId!;
        }
        await this.store.saveRoom(stored);
        this.onRoomUpdated(state);
        listChanged = true;
      } else {
        seat.connected = false;
        if (state.game) {
          state.game = {
            ...state.game,
            players: state.game.players.map((p) =>
              p.id === playerId ? { ...p, connected: false } : p
            ),
          };
        }
        await this.store.saveRoom(stored);
        this.onRoomUpdated(state);
      }
    });

    if (listChanged) {
      this.onRoomsListChanged(await this.store.getWaitingSummaries());
    }
  }

  public async handleDisconnect(socketId: string): Promise<void> {
    const binding = await this.store.getSocketBinding(socketId);
    if (!binding) return;
    await this.store.deleteSocketBinding(socketId);

    const { code, playerId } = binding;
    await this.store.withRoomLock(code, async () => {
      const stored = await this.store.getRoom(code);
      if (!stored) return;

      const seat = stored.state.seats.find((s) => s.playerId === playerId);
      if (!seat) return;

      seat.connected = false;
      if (stored.state.game) {
        stored.state.game = {
          ...stored.state.game,
          players: stored.state.game.players.map((p) =>
            p.id === playerId ? { ...p, connected: false } : p
          ),
        };
      }
      await this.store.saveRoom(stored);
      this.onRoomUpdated(stored.state);
    });
  }

  public async selectSeat(
    code: string,
    playerId: string,
    color: PlayerColor
  ): Promise<void> {
    const normalized = normalizeCode(code);
    await this.store.withRoomLock(normalized, async () => {
      const stored = await this.store.getRoom(normalized);
      if (!stored || stored.state.status !== 'waiting') return;

      const currentSeat = stored.state.seats.find(
        (s) => s.playerId === playerId
      );
      const targetSeat = stored.state.seats.find((s) => s.color === color);
      if (!currentSeat || !targetSeat || targetSeat.playerId !== null) return;

      targetSeat.playerId = currentSeat.playerId;
      targetSeat.name = currentSeat.name;
      targetSeat.isBot = false;
      targetSeat.connected = currentSeat.connected;
      targetSeat.ready = true;

      currentSeat.playerId = null;
      currentSeat.name = null;
      currentSeat.connected = false;
      currentSeat.ready = false;

      await this.store.saveRoom(stored);
      this.onRoomUpdated(stored.state);
    });
  }

  public async addBot(
    code: string,
    playerId: string,
    color?: PlayerColor
  ): Promise<void> {
    const normalized = normalizeCode(code);
    let updated = false;

    await this.store.withRoomLock(normalized, async () => {
      const stored = await this.store.getRoom(normalized);
      if (!stored || stored.state.status !== 'waiting') return;
      if (stored.state.hostId !== playerId) return;

      const target = color
        ? stored.state.seats.find(
            (s) => s.color === color && s.playerId === null
          )
        : stored.state.seats.find((s) => s.playerId === null);

      if (!target) return;

      target.playerId = `bot-${target.color}-${crypto.randomInt(100, 999)}`;
      target.name = `${COLOR_PALETTES[target.color].name} Bot`;
      target.isBot = true;
      target.connected = true;
      target.ready = true;

      await this.store.saveRoom(stored);
      this.onRoomUpdated(stored.state);
      updated = true;
    });

    if (updated) {
      this.onRoomsListChanged(await this.store.getWaitingSummaries());
    }
  }

  public async removeBot(
    code: string,
    playerId: string,
    color: PlayerColor
  ): Promise<void> {
    const normalized = normalizeCode(code);
    let updated = false;

    await this.store.withRoomLock(normalized, async () => {
      const stored = await this.store.getRoom(normalized);
      if (!stored || stored.state.status !== 'waiting') return;
      if (stored.state.hostId !== playerId) return;

      const target = stored.state.seats.find(
        (s) => s.color === color && s.isBot
      );
      if (!target) return;

      target.playerId = null;
      target.name = null;
      target.isBot = false;
      target.connected = false;
      target.ready = false;

      await this.store.saveRoom(stored);
      this.onRoomUpdated(stored.state);
      updated = true;
    });

    if (updated) {
      this.onRoomsListChanged(await this.store.getWaitingSummaries());
    }
  }

  public async startGame(
    code: string,
    playerId: string
  ): Promise<RoomActionResult> {
    const normalized = normalizeCode(code);
    const result = await this.store.withRoomLock<RoomActionResult>(
      normalized,
      async () => {
        const stored = await this.store.getRoom(normalized);
        if (!stored) return { ok: false, error: 'Room not found.' };
        if (stored.state.hostId !== playerId) {
          return { ok: false, error: 'Only the host can start the game.' };
        }
        if (stored.state.status !== 'waiting') {
          return { ok: false, error: 'Game already started.' };
        }

        const occupied = stored.state.seats.filter((s) => s.playerId !== null);
        if (occupied.length < 2) {
          return {
            ok: false,
            error: 'Need at least 2 players (or bots) to start.',
          };
        }

        stored.state.status = 'playing';
        stored.state.game = createInitialGameState(
          stored.state.boardType,
          stored.state.seats
        );

        await this.store.saveRoom(stored);
        this.onRoomUpdated(stored.state);
        return { ok: true, room: stored.state };
      }
    );

    if (result.ok && result.room) {
      this.onRoomsListChanged(await this.store.getWaitingSummaries());
      void this.runBotTurnsIfNeeded(result.room.code);
    }

    return result;
  }

  public async rollDiceAction(code: string, playerId: string): Promise<void> {
    const normalized = normalizeCode(code);
    let shouldCheckBots = false;

    await this.store.withRoomLock(normalized, async () => {
      const stored = await this.store.getRoom(normalized);
      if (!stored || !stored.state.game) return;
      const game = stored.state.game;
      if (game.phase !== 'roll') return;

      const currentPlayer = game.players[game.currentTurnIndex];
      if (!currentPlayer || currentPlayer.id !== playerId) return;

      const roll = crypto.randomInt(1, 7);
      stored.state.game = rollDice(game, roll);

      if (stored.state.game.phase === 'finished') {
        stored.state.status = 'finished';
      }

      await this.store.saveRoom(stored);
      this.onRoomUpdated(stored.state);
      shouldCheckBots = true;
    });

    if (shouldCheckBots) {
      void this.runBotTurnsIfNeeded(normalized);
    }
  }

  public async moveTokenAction(
    code: string,
    playerId: string,
    tokenId: number
  ): Promise<void> {
    const normalized = normalizeCode(code);
    let shouldCheckBots = false;

    await this.store.withRoomLock(normalized, async () => {
      const stored = await this.store.getRoom(normalized);
      if (!stored || !stored.state.game) return;
      const game = stored.state.game;
      if (game.phase !== 'move') return;

      const currentPlayer = game.players[game.currentTurnIndex];
      if (!currentPlayer || currentPlayer.id !== playerId) return;

      const nextGame = applyMove(game, tokenId);
      if (nextGame === game) return;

      stored.state.game = nextGame;
      if (nextGame.phase === 'finished') {
        stored.state.status = 'finished';
      }

      await this.store.saveRoom(stored);
      this.onRoomUpdated(stored.state);
      shouldCheckBots = true;
    });

    if (shouldCheckBots) {
      void this.runBotTurnsIfNeeded(normalized);
    }
  }

  public async playAgain(code: string, playerId: string): Promise<void> {
    const normalized = normalizeCode(code);
    let changed = false;

    await this.store.withRoomLock(normalized, async () => {
      const stored = await this.store.getRoom(normalized);
      if (!stored) return;
      if (stored.state.hostId !== playerId) return;

      stored.state.status = 'waiting';
      stored.state.game = null;
      await this.store.saveRoom(stored);
      this.onRoomUpdated(stored.state);
      changed = true;
    });

    if (changed) {
      this.onRoomsListChanged(await this.store.getWaitingSummaries());
    }
  }

  public async destroyRoom(code: string): Promise<void> {
    await this.store.deleteRoom(normalizeCode(code));
  }

  private async runBotTurnsIfNeeded(code: string): Promise<void> {
    if (this.activeBotLoops.has(code)) return;
    this.activeBotLoops.add(code);

    try {
      for (let step = 0; step < 30; step++) {
        const currentStored = await this.store.getRoom(code);
        const currentGame = currentStored?.state.game;
        if (!currentGame || currentGame.phase === 'finished') break;
        const activePlayer = currentGame.players[currentGame.currentTurnIndex];
        if (!activePlayer || !activePlayer.isBot) break;

        await delay(currentGame.phase === 'roll' ? 550 : 600);

        let keepGoing = false;
        await this.store.withRoomLock(code, async () => {
          const latestStored = await this.store.getRoom(code);
          const latestGame = latestStored?.state.game;
          if (!latestStored || !latestGame || latestGame.phase === 'finished') {
            return;
          }
          const bot = latestGame.players[latestGame.currentTurnIndex];
          if (!bot || !bot.isBot) return;

          let updatedGame = latestGame;
          if (latestGame.phase === 'roll') {
            const roll = crypto.randomInt(1, 7);
            updatedGame = rollDice(latestGame, roll);
          } else if (latestGame.phase === 'move') {
            const tokenId = chooseBotToken(latestGame);
            if (tokenId !== null) {
              updatedGame = applyMove(latestGame, tokenId);
            }
          }

          latestStored.state.game = updatedGame;
          if (updatedGame.phase === 'finished') {
            latestStored.state.status = 'finished';
          }

          await this.store.saveRoom(latestStored);
          this.onRoomUpdated(latestStored.state);

          const nextPlayer = updatedGame.players[updatedGame.currentTurnIndex];
          keepGoing =
            updatedGame.phase !== 'finished' && Boolean(nextPlayer?.isBot);
        });

        if (!keepGoing) break;
      }
    } finally {
      this.activeBotLoops.delete(code);
    }
  }
}
