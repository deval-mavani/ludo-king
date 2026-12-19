import type http from 'node:http';
import { createAdapter } from '@socket.io/redis-adapter';
import { Redis as IoRedis } from 'ioredis';
import { Server } from 'socket.io';
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from '../../shared/socketEvents.js';
import { RoomManager } from './roomManager.js';
import { createRoomStoreFromEnv } from './roomStore.js';

export function attachSocketServer(server: http.Server) {
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(server, {
    path: '/api/socket-io',
    addTrailingSlash: false,
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
  });

  const redisUrl = process.env.REDIS_URL ?? process.env.KV_URL;
  if (redisUrl) {
    const pubClient = new IoRedis(redisUrl, {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
    });
    const subClient = pubClient.duplicate();
    pubClient.on('error', (err: unknown) => {
      console.error('Redis pubClient error:', err);
    });
    subClient.on('error', (err: unknown) => {
      console.error('Redis subClient error:', err);
    });
    io.adapter(createAdapter(pubClient, subClient));
  }

  const store = createRoomStoreFromEnv();
  const roomManager = new RoomManager(
    (room) => {
      io.to(room.code).emit('room_updated', room);
    },
    (summaries) => {
      io.emit('rooms_list', summaries);
    },
    store
  );

  io.on('connection', (socket) => {
    void roomManager
      .getSummaries()
      .then((list) => socket.emit('rooms_list', list))
      .catch((err) => console.error('list_rooms on connect error:', err));

    socket.on('list_rooms', async () => {
      try {
        socket.emit('rooms_list', await roomManager.getSummaries());
      } catch (err) {
        console.error('list_rooms error:', err);
      }
    });

    socket.on('create_room', async (payload, ack) => {
      try {
        const result = await roomManager.createRoom(payload, socket.id);
        if (result.ok && result.room) {
          await socket.join(result.room.code);
        }
        ack(result);
      } catch (err) {
        console.error('create_room error:', err);
        ack({ ok: false, error: 'Failed to create room.' });
      }
    });

    socket.on('join_room', async (payload, ack) => {
      try {
        const result = await roomManager.joinRoom(payload, socket.id);
        if (result.ok && result.room) {
          await socket.join(result.room.code);
        }
        ack(result);
      } catch (err) {
        console.error('join_room error:', err);
        ack({ ok: false, error: 'Failed to join room.' });
      }
    });

    socket.on('leave_room', async ({ code, playerId }) => {
      try {
        await socket.leave(code.trim().toUpperCase());
        await roomManager.leaveRoom(code, playerId, socket.id);
      } catch (err) {
        console.error('leave_room error:', err);
      }
    });

    socket.on('select_seat', async ({ code, playerId, color }) => {
      try {
        await roomManager.selectSeat(code, playerId, color);
      } catch (err) {
        console.error('select_seat error:', err);
      }
    });

    socket.on('add_bot', async ({ code, playerId, color }) => {
      try {
        await roomManager.addBot(code, playerId, color);
      } catch (err) {
        console.error('add_bot error:', err);
      }
    });

    socket.on('remove_bot', async ({ code, playerId, color }) => {
      try {
        await roomManager.removeBot(code, playerId, color);
      } catch (err) {
        console.error('remove_bot error:', err);
      }
    });

    socket.on('start_game', async ({ code, playerId }, ack) => {
      try {
        const res = await roomManager.startGame(code, playerId);
        if (ack) ack(res);
      } catch (err) {
        console.error('start_game error:', err);
        if (ack) ack({ ok: false, error: 'Failed to start game.' });
      }
    });

    socket.on('roll_dice', async ({ code, playerId }) => {
      try {
        await roomManager.rollDiceAction(code, playerId);
      } catch (err) {
        console.error('roll_dice error:', err);
      }
    });

    socket.on('move_token', async ({ code, playerId, tokenId }) => {
      try {
        await roomManager.moveTokenAction(code, playerId, tokenId);
      } catch (err) {
        console.error('move_token error:', err);
      }
    });

    socket.on('play_again', async ({ code, playerId }) => {
      try {
        await roomManager.playAgain(code, playerId);
      } catch (err) {
        console.error('play_again error:', err);
      }
    });

    socket.on('disconnect', async () => {
      try {
        await roomManager.handleDisconnect(socket.id);
      } catch (err) {
        console.error('disconnect error:', err);
      }
    });
  });

  return { io, roomManager };
}
