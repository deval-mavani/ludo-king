import http from 'node:http';
import { attachSocketServer } from '../server/src/socketHandler.js';

const server = http.createServer();
attachSocketServer(server);

export default server;
