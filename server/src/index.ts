import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { Server } from 'socket.io';
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from '../../shared/socketEvents.js';
import { RoomManager } from './roomManager.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 3001);

const app = express();
app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, timestamp: Date.now() });
});

const candidateDistDirs = [
  path.resolve(__dirname, '../../dist/client'),
  path.resolve(__dirname, '../../../../dist/client'),
  path.resolve(process.cwd(), 'dist/client'),
];
const clientDistDir = candidateDistDirs.find((dir) => fs.existsSync(dir));
if (clientDistDir) {
  app.use(express.static(clientDistDir));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(clientDistDir, 'index.html'));
  });
}

const server = http.createServer(app);
const io = new Server<ClientToServerEvents, ServerToClientEvents>(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

const roomManager = new RoomManager(
  (room) => {
    io.to(room.code).emit('room_updated', room);
  },
  (summaries) => {
    io.emit('rooms_list', summaries);
  }
);

io.on('connection', (socket) => {
  socket.emit('rooms_list', roomManager.getSummaries());

  socket.on('list_rooms', () => {
    socket.emit('rooms_list', roomManager.getSummaries());
  });

  socket.on('create_room', (payload, ack) => {
    const result = roomManager.createRoom(payload, socket.id);
    if (result.ok && result.room) {
      socket.join(result.room.code);
    }
    ack(result);
  });

  socket.on('join_room', (payload, ack) => {
    const result = roomManager.joinRoom(payload, socket.id);
    if (result.ok && result.room) {
      socket.join(result.room.code);
    }
    ack(result);
  });

  socket.on('leave_room', ({ code, playerId }) => {
    socket.leave(code.toUpperCase());
    roomManager.leaveRoom(code, playerId, socket.id);
  });

  socket.on('select_seat', ({ code, playerId, color }) => {
    roomManager.selectSeat(code, playerId, color);
  });

  socket.on('add_bot', ({ code, playerId, color }) => {
    roomManager.addBot(code, playerId, color);
  });

  socket.on('remove_bot', ({ code, playerId, color }) => {
    roomManager.removeBot(code, playerId, color);
  });

  socket.on('start_game', ({ code, playerId }, ack) => {
    const res = roomManager.startGame(code, playerId);
    if (ack) ack(res);
  });

  socket.on('roll_dice', ({ code, playerId }) => {
    roomManager.rollDiceAction(code, playerId);
  });

  socket.on('move_token', ({ code, playerId, tokenId }) => {
    roomManager.moveTokenAction(code, playerId, tokenId);
  });

  socket.on('play_again', ({ code, playerId }) => {
    roomManager.playAgain(code, playerId);
  });

  socket.on('disconnect', () => {
    roomManager.handleDisconnect(socket.id);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Ludo King multiplayer server listening on:`);
  console.log(`  Local:   http://localhost:${PORT}`);
  const nets = os.networkInterfaces();
  for (const ifaces of Object.values(nets)) {
    for (const net of ifaces ?? []) {
      if (net.family === 'IPv4' && !net.internal) {
        console.log(`  Network: http://${net.address}:${PORT}`);
      }
    }
  }
});
