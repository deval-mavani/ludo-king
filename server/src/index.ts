import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { attachSocketServer } from './socketHandler.js';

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
attachSocketServer(server);

server.listen(PORT, '0.0.0.0', () => {
  console.log('Ludo King multiplayer server listening on:');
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
