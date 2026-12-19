import crypto from 'node:crypto';
import { COLOR_PALETTES, getSeatsConfig } from '../../shared/board.js';
import {
  applyMove,
  createInitialGameState,
  rollDice,
} from '../../shared/engine.js';
import type {
  RoomActionResult,
} from '../../shared/socketEvents.js';
import type {
  BoardType,
  LobbySeat,
  PlayerColor,
  RoomState,
  RoomSummary,
} from '../../shared/types.js';
import { chooseBotToken } from './botAi.js';

interface InternalRoom {
  state: RoomState;
  createdAt: number;
  socketMap: Map<string, string>; // socketId -> playerId
  botTimer: ReturnType<typeof setTimeout> | null;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRoomCode(existing: Set<string>): string {
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += CODE_ALPHABET[crypto.randomInt(0, CODE_ALPHABET.length)];
    }
    if (!existing.has(code)) return code;
  }
  return `LUDO${crypto.randomInt(10, 99)}`;
}

export class RoomManager {
  private rooms = new Map<string, InternalRoom>();
  private onRoomUpdated: (room: RoomState) => void;
  private onRoomsListChanged: (summaries: RoomSummary[]) => void;

  constructor(
    onRoomUpdated: (room: RoomState) => void,
    onRoomsListChanged: (summaries: RoomSummary[]) => void
  ) {
    this.onRoomUpdated = onRoomUpdated;
    this.onRoomsListChanged = onRoomsListChanged;
  }

  public getSummaries(): RoomSummary[] {
    const list: RoomSummary[] = [];
    for (const internal of this.rooms.values()) {
      const { state, createdAt } = internal;
      if (state.status !== 'waiting') continue;
      const hostSeat = state.seats.find((s) => s.playerId === state.hostId);
      const occupied = state.seats.filter((s) => s.playerId !== null);
      list.push({
        code: state.code,
        hostName: hostSeat?.name ?? 'Host',
        maxPlayers: state.maxPlayers,
        boardType: state.boardType,
        playerCount: occupied.filter((s) => !s.isBot).length,
        botCount: occupied.filter((s) => s.isBot).length,
        status: state.status,
        createdAt,
      });
    }
    return list.sort((a, b) => b.createdAt - a.createdAt);
  }

  public createRoom(
    params: {
      playerName: string;
      maxPlayers: 2 | 3 | 4 | 5 | 6;
      boardType: BoardType;
      playerId: string;
    },
    socketId: string
  ): RoomActionResult {
    const cleanName = params.playerName.trim().slice(0, 18) || 'Player 1';
    const effectiveBoardType: BoardType =
      params.maxPlayers >= 5 ? '6p' : params.boardType;

    const code = generateRoomCode(new Set(this.rooms.keys()));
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

    const internal: InternalRoom = {
      state: roomState,
      createdAt: Date.now(),
      socketMap: new Map([[socketId, params.playerId]]),
      botTimer: null,
    };
    this.rooms.set(code, internal);
    this.onRoomsListChanged(this.getSummaries());
    return { ok: true, room: roomState };
  }

  public joinRoom(
    params: { code: string; playerName: string; playerId: string },
    socketId: string
  ): RoomActionResult {
    const normalizedCode = params.code.trim().toUpperCase();
    const internal = this.rooms.get(normalizedCode);
    if (!internal) {
      return { ok: false, error: `Room "${normalizedCode}" not found.` };
    }

    const cleanName = params.playerName.trim().slice(0, 18) || 'Player';
    const { state } = internal;

    // Check if playerId is already in this room (reconnect)
    const existingSeat = state.seats.find((s) => s.playerId === params.playerId);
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
      internal.socketMap.set(socketId, params.playerId);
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
    internal.socketMap.set(socketId, params.playerId);

    this.onRoomUpdated(state);
    this.onRoomsListChanged(this.getSummaries());
    return { ok: true, room: state };
  }

  public leaveRoom(code: string, playerId: string, socketId?: string): void {
    const internal = this.rooms.get(code.toUpperCase());
    if (!internal) return;

    if (socketId) {
      internal.socketMap.delete(socketId);
    }

    const { state } = internal;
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
        this.destroyRoom(state.code);
        this.onRoomsListChanged(this.getSummaries());
        return;
      }

      if (state.hostId === playerId) {
        state.hostId = remainingHumans[0].playerId!;
      }
      this.onRoomUpdated(state);
      this.onRoomsListChanged(this.getSummaries());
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
      this.onRoomUpdated(state);
    }
  }

  public handleDisconnect(socketId: string): void {
    for (const internal of this.rooms.values()) {
      const playerId = internal.socketMap.get(socketId);
      if (playerId) {
        internal.socketMap.delete(socketId);
        // Only mark disconnected if no other socket holds this playerId
        const stillConnected = Array.from(internal.socketMap.values()).includes(
          playerId
        );
        if (!stillConnected) {
          const seat = internal.state.seats.find((s) => s.playerId === playerId);
          if (seat) {
            seat.connected = false;
            if (internal.state.game) {
              internal.state.game = {
                ...internal.state.game,
                players: internal.state.game.players.map((p) =>
                  p.id === playerId ? { ...p, connected: false } : p
                ),
              };
            }
            this.onRoomUpdated(internal.state);
          }
        }
      }
    }
  }

  public selectSeat(code: string, playerId: string, color: PlayerColor): void {
    const internal = this.rooms.get(code.toUpperCase());
    if (!internal || internal.state.status !== 'waiting') return;

    const currentSeat = internal.state.seats.find((s) => s.playerId === playerId);
    const targetSeat = internal.state.seats.find((s) => s.color === color);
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

    this.onRoomUpdated(internal.state);
  }

  public addBot(code: string, playerId: string, color?: PlayerColor): void {
    const internal = this.rooms.get(code.toUpperCase());
    if (!internal || internal.state.status !== 'waiting') return;
    if (internal.state.hostId !== playerId) return;

    const target = color
      ? internal.state.seats.find((s) => s.color === color && s.playerId === null)
      : internal.state.seats.find((s) => s.playerId === null);

    if (!target) return;

    target.playerId = `bot-${target.color}-${crypto.randomInt(100, 999)}`;
    target.name = `${COLOR_PALETTES[target.color].name} Bot`;
    target.isBot = true;
    target.connected = true;
    target.ready = true;

    this.onRoomUpdated(internal.state);
    this.onRoomsListChanged(this.getSummaries());
  }

  public removeBot(code: string, playerId: string, color: PlayerColor): void {
    const internal = this.rooms.get(code.toUpperCase());
    if (!internal || internal.state.status !== 'waiting') return;
    if (internal.state.hostId !== playerId) return;

    const target = internal.state.seats.find(
      (s) => s.color === color && s.isBot
    );
    if (!target) return;

    target.playerId = null;
    target.name = null;
    target.isBot = false;
    target.connected = false;
    target.ready = false;

    this.onRoomUpdated(internal.state);
    this.onRoomsListChanged(this.getSummaries());
  }

  public startGame(code: string, playerId: string): RoomActionResult {
    const internal = this.rooms.get(code.toUpperCase());
    if (!internal) return { ok: false, error: 'Room not found.' };
    if (internal.state.hostId !== playerId) {
      return { ok: false, error: 'Only the host can start the game.' };
    }
    if (internal.state.status !== 'waiting') {
      return { ok: false, error: 'Game already started.' };
    }

    const occupied = internal.state.seats.filter((s) => s.playerId !== null);
    if (occupied.length < 2) {
      return {
        ok: false,
        error: 'Need at least 2 players (or bots) to start.',
      };
    }

    internal.state.status = 'playing';
    internal.state.game = createInitialGameState(
      internal.state.boardType,
      internal.state.seats
    );

    this.onRoomUpdated(internal.state);
    this.onRoomsListChanged(this.getSummaries());
    this.scheduleBotTurnIfNeeded(internal);
    return { ok: true, room: internal.state };
  }

  public rollDiceAction(code: string, playerId: string): void {
    const internal = this.rooms.get(code.toUpperCase());
    if (!internal || !internal.state.game) return;
    const game = internal.state.game;
    if (game.phase !== 'roll') return;

    const currentPlayer = game.players[game.currentTurnIndex];
    if (!currentPlayer || currentPlayer.id !== playerId) return;

    const roll = crypto.randomInt(1, 7);
    internal.state.game = rollDice(game, roll);

    if (internal.state.game.phase === 'finished') {
      internal.state.status = 'finished';
    }
    this.onRoomUpdated(internal.state);
    this.scheduleBotTurnIfNeeded(internal);
  }

  public moveTokenAction(code: string, playerId: string, tokenId: number): void {
    const internal = this.rooms.get(code.toUpperCase());
    if (!internal || !internal.state.game) return;
    const game = internal.state.game;
    if (game.phase !== 'move') return;

    const currentPlayer = game.players[game.currentTurnIndex];
    if (!currentPlayer || currentPlayer.id !== playerId) return;

    const nextGame = applyMove(game, tokenId);
    if (nextGame === game) return;

    internal.state.game = nextGame;
    if (nextGame.phase === 'finished') {
      internal.state.status = 'finished';
    }
    this.onRoomUpdated(internal.state);
    this.scheduleBotTurnIfNeeded(internal);
  }

  public playAgain(code: string, playerId: string): void {
    const internal = this.rooms.get(code.toUpperCase());
    if (!internal) return;
    if (internal.state.hostId !== playerId) return;

    this.clearBotTimer(internal);
    internal.state.status = 'waiting';
    internal.state.game = null;
    this.onRoomUpdated(internal.state);
    this.onRoomsListChanged(this.getSummaries());
  }

  private scheduleBotTurnIfNeeded(internal: InternalRoom): void {
    this.clearBotTimer(internal);
    const game = internal.state.game;
    if (!game || game.phase === 'finished') return;

    const currentPlayer = game.players[game.currentTurnIndex];
    if (!currentPlayer || !currentPlayer.isBot) return;

    const delay = game.phase === 'roll' ? 650 : 700;
    internal.botTimer = setTimeout(() => {
      internal.botTimer = null;
      const latestGame = internal.state.game;
      if (!latestGame || latestGame.phase === 'finished') return;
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
      internal.state.game = updatedGame;

      if (updatedGame.phase === 'finished') {
        internal.state.status = 'finished';
      }
      this.onRoomUpdated(internal.state);
      this.scheduleBotTurnIfNeeded(internal);
    }, delay);
  }

  private clearBotTimer(internal: InternalRoom): void {
    if (internal.botTimer) {
      clearTimeout(internal.botTimer);
      internal.botTimer = null;
    }
  }

  public destroyRoom(code: string): void {
    const internal = this.rooms.get(code);
    if (!internal) return;
    this.clearBotTimer(internal);
    this.rooms.delete(code);
  }
}
