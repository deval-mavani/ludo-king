import type { BoardType, PlayerColor, RoomState, RoomSummary } from './types.js';

export interface CreateRoomPayload {
  playerName: string;
  maxPlayers: 2 | 3 | 4 | 5 | 6;
  boardType: BoardType;
  playerId: string;
}

export interface JoinRoomPayload {
  code: string;
  playerName: string;
  playerId: string;
}

export interface RoomActionResult {
  ok: boolean;
  error?: string;
  room?: RoomState;
}

export interface ServerToClientEvents {
  room_updated: (room: RoomState) => void;
  rooms_list: (rooms: RoomSummary[]) => void;
  error_message: (message: string) => void;
}

export interface ClientToServerEvents {
  list_rooms: () => void;
  create_room: (
    payload: CreateRoomPayload,
    ack: (res: RoomActionResult) => void
  ) => void;
  join_room: (
    payload: JoinRoomPayload,
    ack: (res: RoomActionResult) => void
  ) => void;
  leave_room: (payload: { code: string; playerId: string }) => void;
  select_seat: (payload: {
    code: string;
    playerId: string;
    color: PlayerColor;
  }) => void;
  add_bot: (payload: {
    code: string;
    playerId: string;
    color?: PlayerColor;
  }) => void;
  remove_bot: (payload: {
    code: string;
    playerId: string;
    color: PlayerColor;
  }) => void;
  start_game: (
    payload: { code: string; playerId: string },
    ack?: (res: RoomActionResult) => void
  ) => void;
  roll_dice: (payload: { code: string; playerId: string }) => void;
  move_token: (payload: {
    code: string;
    playerId: string;
    tokenId: number;
  }) => void;
  play_again: (payload: { code: string; playerId: string }) => void;
}
