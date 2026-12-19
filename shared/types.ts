export type BoardType = '4p' | '6p';

export type PlayerColor = 'red' | 'green' | 'yellow' | 'blue' | 'purple' | 'orange';

export interface ColorPalette {
  id: PlayerColor;
  name: string;
  primary: string;
  dark: string;
  light: string;
  tint: string;
  textOnPrimary: string;
}

export interface Token {
  id: number; // 0..3
  color: PlayerColor;
  /**
   * -1 = in home base (yard)
   * 0..outerStepsToGate = on shared outer track (relative to player's start cell)
   * (outerStepsToGate + 1)..(goalProgress - 1) = on player's private home stretch (5 cells)
   * goalProgress = reached center home goal
   */
  progress: number;
}

export interface PlayerState {
  id: string;
  name: string;
  color: PlayerColor;
  armIndex: number;
  isBot: boolean;
  connected: boolean;
  tokens: Token[];
  finishedRank: number | null; // 1 for 1st place, etc.
}

export type TurnPhase = 'roll' | 'move' | 'finished';

export interface GameEventLog {
  id: string;
  timestamp: number;
  text: string;
  color?: PlayerColor;
  type: 'info' | 'roll' | 'capture' | 'home' | 'win';
}

export interface GameState {
  boardType: BoardType;
  numArms: 4 | 6;
  trackLength: number;
  outerStepsToGate: number;
  goalProgress: number;
  players: PlayerState[];
  currentTurnIndex: number;
  phase: TurnPhase;
  diceValue: number | null;
  consecutiveSixes: number;
  legalTokenIds: number[];
  winners: PlayerColor[];
  lastMove: {
    playerColor: PlayerColor;
    tokenId: number;
    fromProgress: number;
    toProgress: number;
    captured: { color: PlayerColor; tokenId: number }[];
    reachedHome: boolean;
  } | null;
  logs: GameEventLog[];
}

export interface LobbySeat {
  armIndex: number;
  color: PlayerColor;
  playerId: string | null;
  name: string | null;
  isBot: boolean;
  connected: boolean;
  ready: boolean;
}

export interface RoomSummary {
  code: string;
  hostName: string;
  maxPlayers: 2 | 3 | 4 | 5 | 6;
  boardType: BoardType;
  playerCount: number;
  botCount: number;
  status: 'waiting' | 'playing' | 'finished';
  createdAt: number;
}

export interface RoomState {
  code: string;
  hostId: string;
  maxPlayers: 2 | 3 | 4 | 5 | 6;
  boardType: BoardType;
  status: 'waiting' | 'playing' | 'finished';
  seats: LobbySeat[];
  game: GameState | null;
}
