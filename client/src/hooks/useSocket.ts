import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type {
  ClientToServerEvents,
  RoomActionResult,
  ServerToClientEvents,
} from '@shared/socketEvents';
import type {
  BoardType,
  PlayerColor,
  RoomState,
  RoomSummary,
} from '@shared/types';

function getOrCreatePlayerId(): string {
  const existing = sessionStorage.getItem('ludo_player_id');
  if (existing) return existing;
  const fresh =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `p-${Math.random().toString(36).slice(2, 11)}`;
  sessionStorage.setItem('ludo_player_id', fresh);
  return fresh;
}

export function useLudoSocket() {
  const [playerId] = useState<string>(() => getOrCreatePlayerId());
  const [connected, setConnected] = useState(false);
  const [room, setRoom] = useState<RoomState | null>(null);
  const [openRooms, setOpenRooms] = useState<RoomSummary[]>([]);
  const [error, setError] = useState<string | null>(null);

  const socketRef = useRef<Socket<
    ServerToClientEvents,
    ClientToServerEvents
  > | null>(null);

  useEffect(() => {
    const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io({
      path: '/api/socket-io',
      transports: ['websocket'],
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      socket.emit('list_rooms');

      const savedCode = sessionStorage.getItem('ludo_room_code');
      const savedName = sessionStorage.getItem('ludo_player_name') || 'Player';
      if (savedCode) {
        socket.emit(
          'join_room',
          { code: savedCode, playerName: savedName, playerId },
          (res) => {
            if (res.ok && res.room) {
              setRoom(res.room);
            } else {
              sessionStorage.removeItem('ludo_room_code');
            }
          }
        );
      }
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('rooms_list', (list) => {
      setOpenRooms(list);
    });

    socket.on('room_updated', (updatedRoom) => {
      setRoom(updatedRoom);
    });

    socket.on('error_message', (msg) => {
      setError(msg);
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [playerId]);

  const createRoom = useCallback(
    (playerName: string, maxPlayers: 2 | 3 | 4 | 5 | 6, boardType: BoardType) =>
      new Promise<RoomActionResult>((resolve) => {
        setError(null);
        const socket = socketRef.current;
        if (!socket) {
          resolve({ ok: false, error: 'Not connected to server.' });
          return;
        }
        sessionStorage.setItem('ludo_player_name', playerName);
        socket.emit(
          'create_room',
          { playerName, maxPlayers, boardType, playerId },
          (res) => {
            if (res.ok && res.room) {
              sessionStorage.setItem('ludo_room_code', res.room.code);
              setRoom(res.room);
            } else if (res.error) {
              setError(res.error);
            }
            resolve(res);
          }
        );
      }),
    [playerId]
  );

  const joinRoom = useCallback(
    (code: string, playerName: string) =>
      new Promise<RoomActionResult>((resolve) => {
        setError(null);
        const socket = socketRef.current;
        if (!socket) {
          resolve({ ok: false, error: 'Not connected to server.' });
          return;
        }
        sessionStorage.setItem('ludo_player_name', playerName);
        socket.emit(
          'join_room',
          { code: code.trim().toUpperCase(), playerName, playerId },
          (res) => {
            if (res.ok && res.room) {
              sessionStorage.setItem('ludo_room_code', res.room.code);
              setRoom(res.room);
            } else if (res.error) {
              setError(res.error);
            }
            resolve(res);
          }
        );
      }),
    [playerId]
  );

  const leaveRoom = useCallback(() => {
    if (room && socketRef.current) {
      socketRef.current.emit('leave_room', { code: room.code, playerId });
    }
    sessionStorage.removeItem('ludo_room_code');
    setRoom(null);
  }, [room, playerId]);

  const selectSeat = useCallback(
    (color: PlayerColor) => {
      if (room && socketRef.current) {
        socketRef.current.emit('select_seat', {
          code: room.code,
          playerId,
          color,
        });
      }
    },
    [room, playerId]
  );

  const addBot = useCallback(
    (color?: PlayerColor) => {
      if (room && socketRef.current) {
        socketRef.current.emit('add_bot', {
          code: room.code,
          playerId,
          color,
        });
      }
    },
    [room, playerId]
  );

  const removeBot = useCallback(
    (color: PlayerColor) => {
      if (room && socketRef.current) {
        socketRef.current.emit('remove_bot', {
          code: room.code,
          playerId,
          color,
        });
      }
    },
    [room, playerId]
  );

  const startGame = useCallback(() => {
    if (room && socketRef.current) {
      socketRef.current.emit('start_game', { code: room.code, playerId }, (res) => {
        if (res && !res.ok && res.error) {
          setError(res.error);
        }
      });
    }
  }, [room, playerId]);

  const rollDice = useCallback(() => {
    if (room && socketRef.current) {
      socketRef.current.emit('roll_dice', { code: room.code, playerId });
    }
  }, [room, playerId]);

  const moveToken = useCallback(
    (tokenId: number) => {
      if (room && socketRef.current) {
        socketRef.current.emit('move_token', {
          code: room.code,
          playerId,
          tokenId,
        });
      }
    },
    [room, playerId]
  );

  const playAgain = useCallback(() => {
    if (room && socketRef.current) {
      socketRef.current.emit('play_again', { code: room.code, playerId });
    }
  }, [room, playerId]);

  return {
    playerId,
    connected,
    room,
    openRooms,
    error,
    setError,
    createRoom,
    joinRoom,
    leaveRoom,
    selectSeat,
    addBot,
    removeBot,
    startGame,
    rollDice,
    moveToken,
    playAgain,
  };
}
