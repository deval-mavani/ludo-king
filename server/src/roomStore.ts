import { Redis } from '@upstash/redis';
import type { RoomState, RoomSummary } from '../../shared/types.js';

export interface StoredRoom {
  state: RoomState;
  createdAt: number;
}

export interface RoomStore {
  getRoom(code: string): Promise<StoredRoom | null>;
  saveRoom(stored: StoredRoom): Promise<void>;
  deleteRoom(code: string): Promise<void>;
  getWaitingSummaries(): Promise<RoomSummary[]>;
  setSocketBinding(socketId: string, code: string, playerId: string): Promise<void>;
  getSocketBinding(socketId: string): Promise<{ code: string; playerId: string } | null>;
  deleteSocketBinding(socketId: string): Promise<void>;
  withRoomLock<T>(code: string, fn: () => Promise<T>): Promise<T>;
}

const ROOM_TTL_SECONDS = 60 * 60 * 6; // 6 hours
const SOCKET_TTL_SECONDS = 60 * 60 * 2; // 2 hours
const WAITING_HASH_KEY = 'ludo:waiting_rooms';

function roomKey(code: string): string {
  return `ludo:room:${code.toUpperCase()}`;
}

function lockKey(code: string): string {
  return `ludo:lock:${code.toUpperCase()}`;
}

function socketKey(socketId: string): string {
  return `ludo:socket:${socketId}`;
}

function toSummary(stored: StoredRoom): RoomSummary {
  const { state, createdAt } = stored;
  const hostSeat = state.seats.find((s) => s.playerId === state.hostId);
  const occupied = state.seats.filter((s) => s.playerId !== null);
  return {
    code: state.code,
    hostName: hostSeat?.name ?? 'Host',
    maxPlayers: state.maxPlayers,
    boardType: state.boardType,
    playerCount: occupied.filter((s) => !s.isBot).length,
    botCount: occupied.filter((s) => s.isBot).length,
    status: state.status,
    createdAt,
  };
}

export class MemoryRoomStore implements RoomStore {
  private rooms = new Map<string, StoredRoom>();
  private sockets = new Map<string, { code: string; playerId: string }>();
  private locks = new Map<string, Promise<void>>();

  async getRoom(code: string): Promise<StoredRoom | null> {
    return this.rooms.get(code.toUpperCase()) ?? null;
  }

  async saveRoom(stored: StoredRoom): Promise<void> {
    this.rooms.set(stored.state.code.toUpperCase(), stored);
  }

  async deleteRoom(code: string): Promise<void> {
    this.rooms.delete(code.toUpperCase());
  }

  async getWaitingSummaries(): Promise<RoomSummary[]> {
    const list: RoomSummary[] = [];
    for (const stored of this.rooms.values()) {
      if (stored.state.status === 'waiting') {
        list.push(toSummary(stored));
      }
    }
    return list.sort((a, b) => b.createdAt - a.createdAt);
  }

  async setSocketBinding(socketId: string, code: string, playerId: string): Promise<void> {
    this.sockets.set(socketId, { code: code.toUpperCase(), playerId });
  }

  async getSocketBinding(socketId: string): Promise<{ code: string; playerId: string } | null> {
    return this.sockets.get(socketId) ?? null;
  }

  async deleteSocketBinding(socketId: string): Promise<void> {
    this.sockets.delete(socketId);
  }

  async withRoomLock<T>(code: string, fn: () => Promise<T>): Promise<T> {
    const key = code.toUpperCase();
    const prev = this.locks.get(key) ?? Promise.resolve();
    let release!: () => void;
    const next = new Promise<void>((res) => {
      release = res;
    });
    this.locks.set(key, next);
    await prev;
    try {
      return await fn();
    } finally {
      release();
      if (this.locks.get(key) === next) {
        this.locks.delete(key);
      }
    }
  }
}

export class UpstashRoomStore implements RoomStore {
  private redis: Redis;

  constructor(url: string, token: string) {
    this.redis = new Redis({ url, token });
  }

  async getRoom(code: string): Promise<StoredRoom | null> {
    const raw = await this.redis.get<StoredRoom>(roomKey(code));
    return raw ?? null;
  }

  async saveRoom(stored: StoredRoom): Promise<void> {
    const code = stored.state.code.toUpperCase();
    await this.redis.set(roomKey(code), stored, { ex: ROOM_TTL_SECONDS });
    if (stored.state.status === 'waiting') {
      await this.redis.hset(WAITING_HASH_KEY, { [code]: toSummary(stored) });
    } else {
      await this.redis.hdel(WAITING_HASH_KEY, code);
    }
  }

  async deleteRoom(code: string): Promise<void> {
    const upper = code.toUpperCase();
    await this.redis.del(roomKey(upper));
    await this.redis.hdel(WAITING_HASH_KEY, upper);
  }

  async getWaitingSummaries(): Promise<RoomSummary[]> {
    const map = await this.redis.hgetall<Record<string, RoomSummary>>(WAITING_HASH_KEY);
    if (!map) return [];
    const now = Date.now();
    const maxAgeMs = ROOM_TTL_SECONDS * 1000;
    const summaries: RoomSummary[] = [];
    const staleCodes: string[] = [];

    for (const [code, summary] of Object.entries(map)) {
      if (!summary || now - summary.createdAt > maxAgeMs) {
        staleCodes.push(code);
      } else {
        summaries.push(summary);
      }
    }

    if (staleCodes.length > 0) {
      await this.redis.hdel(WAITING_HASH_KEY, ...staleCodes);
    }

    return summaries.sort((a, b) => b.createdAt - a.createdAt);
  }

  async setSocketBinding(socketId: string, code: string, playerId: string): Promise<void> {
    await this.redis.set(
      socketKey(socketId),
      { code: code.toUpperCase(), playerId },
      { ex: SOCKET_TTL_SECONDS }
    );
  }

  async getSocketBinding(socketId: string): Promise<{ code: string; playerId: string } | null> {
    const raw = await this.redis.get<{ code: string; playerId: string }>(socketKey(socketId));
    return raw ?? null;
  }

  async deleteSocketBinding(socketId: string): Promise<void> {
    await this.redis.del(socketKey(socketId));
  }

  async withRoomLock<T>(code: string, fn: () => Promise<T>): Promise<T> {
    const key = lockKey(code);
    const token = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    let acquired = false;

    for (let attempt = 0; attempt < 25; attempt++) {
      const res = await this.redis.set(key, token, { nx: true, px: 4000 });
      if (res === 'OK') {
        acquired = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 60));
    }

    try {
      return await fn();
    } finally {
      if (acquired) {
        await this.redis.del(key).catch(() => {});
      }
    }
  }
}

export function createRoomStoreFromEnv(): RoomStore {
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    return new UpstashRoomStore(url, token);
  }
  return new MemoryRoomStore();
}
