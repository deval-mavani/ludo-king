import {
  COLOR_PALETTES,
  getBoardMetrics,
  getGlobalTrackIndex,
  isSafeTrackIndex,
} from './board.js';
import type {
  BoardType,
  GameEventLog,
  GameState,
  LobbySeat,
  PlayerColor,
  PlayerState,
} from './types.js';

let logCounter = 0;
function makeLog(
  text: string,
  type: GameEventLog['type'],
  color?: PlayerColor
): GameEventLog {
  logCounter += 1;
  return {
    id: `${Date.now()}-${logCounter}`,
    timestamp: Date.now(),
    text,
    type,
    color,
  };
}

function appendLog(logs: GameEventLog[], entry: GameEventLog): GameEventLog[] {
  const next = [...logs, entry];
  return next.length > 40 ? next.slice(next.length - 40) : next;
}

export function createInitialGameState(
  boardType: BoardType,
  seats: LobbySeat[]
): GameState {
  const metrics = getBoardMetrics(boardType);
  const activeSeats = seats.filter((s) => s.playerId !== null);
  const players: PlayerState[] = activeSeats.map((seat) => ({
    id: seat.playerId!,
    name: seat.name || COLOR_PALETTES[seat.color].name,
    color: seat.color,
    armIndex: seat.armIndex,
    isBot: seat.isBot,
    connected: seat.connected,
    tokens: [0, 1, 2, 3].map((id) => ({
      id,
      color: seat.color,
      progress: -1,
    })),
    finishedRank: null,
  }));

  return {
    boardType,
    numArms: metrics.numArms,
    trackLength: metrics.trackLength,
    outerStepsToGate: metrics.outerStepsToGate,
    goalProgress: metrics.goalProgress,
    players,
    currentTurnIndex: 0,
    phase: 'roll',
    diceValue: null,
    consecutiveSixes: 0,
    legalTokenIds: [],
    winners: [],
    lastMove: null,
    logs: [
      makeLog(
        `Match started (${players.length} players, ${boardType === '6p' ? 'Hexagonal 6-Arm' : 'Classic Square'} board). ${players[0]?.name ?? 'Player 1'} rolls first!`,
        'info',
        players[0]?.color
      ),
    ],
  };
}

export function getLegalTokenIds(
  state: GameState,
  playerIndex: number,
  diceValue: number
): number[] {
  const player = state.players[playerIndex];
  if (!player || player.finishedRank !== null) return [];

  const legal: number[] = [];
  for (const token of player.tokens) {
    if (token.progress === -1) {
      if (diceValue === 6) legal.push(token.id);
    } else if (token.progress < state.goalProgress) {
      if (token.progress + diceValue <= state.goalProgress) {
        legal.push(token.id);
      }
    }
  }
  return legal;
}

export function getNextActiveTurnIndex(
  players: PlayerState[],
  fromIndex: number
): number {
  const total = players.length;
  for (let offset = 1; offset <= total; offset++) {
    const idx = (fromIndex + offset) % total;
    if (players[idx].finishedRank === null) {
      return idx;
    }
  }
  return fromIndex;
}

export function rollDice(state: GameState, forcedRoll?: number): GameState {
  if (state.phase !== 'roll') return state;

  const player = state.players[state.currentTurnIndex];
  if (!player || player.finishedRank !== null) return state;

  const diceValue =
    forcedRoll !== undefined
      ? forcedRoll
      : 1 + Math.floor(Math.random() * 6);

  // Three consecutive 6s forfeits turn
  if (diceValue === 6 && state.consecutiveSixes >= 2) {
    const nextIdx = getNextActiveTurnIndex(state.players, state.currentTurnIndex);
    return {
      ...state,
      diceValue,
      consecutiveSixes: 0,
      legalTokenIds: [],
      currentTurnIndex: nextIdx,
      phase: 'roll',
      logs: appendLog(
        state.logs,
        makeLog(
          `${player.name} rolled three 6s in a row — turn forfeited!`,
          'roll',
          player.color
        )
      ),
    };
  }

  const legalTokenIds = getLegalTokenIds(state, state.currentTurnIndex, diceValue);

  if (legalTokenIds.length === 0) {
    const nextIdx = getNextActiveTurnIndex(state.players, state.currentTurnIndex);
    return {
      ...state,
      diceValue,
      consecutiveSixes: 0,
      legalTokenIds: [],
      currentTurnIndex: nextIdx,
      phase: 'roll',
      logs: appendLog(
        state.logs,
        makeLog(
          `${player.name} rolled ${diceValue} — no legal moves.`,
          'roll',
          player.color
        )
      ),
    };
  }

  return {
    ...state,
    diceValue,
    consecutiveSixes: diceValue === 6 ? state.consecutiveSixes + 1 : 0,
    legalTokenIds,
    phase: 'move',
    logs: appendLog(
      state.logs,
      makeLog(`${player.name} rolled ${diceValue}.`, 'roll', player.color)
    ),
  };
}

export function applyMove(state: GameState, tokenId: number): GameState {
  if (state.phase !== 'move' || state.diceValue === null) return state;
  if (!state.legalTokenIds.includes(tokenId)) return state;

  const playerIdx = state.currentTurnIndex;
  const currentPlayer = state.players[playerIdx];
  const token = currentPlayer.tokens.find((t) => t.id === tokenId);
  if (!token) return state;

  const fromProgress = token.progress;
  const toProgress = fromProgress === -1 ? 0 : fromProgress + state.diceValue;

  const captured: { color: PlayerColor; tokenId: number }[] = [];
  let landedGlobalIndex: number | null = null;

  if (toProgress >= 0 && toProgress <= state.outerStepsToGate) {
    landedGlobalIndex = getGlobalTrackIndex(
      currentPlayer.armIndex,
      toProgress,
      state.boardType
    );
  }

  const isSafe =
    landedGlobalIndex === null ||
    isSafeTrackIndex(landedGlobalIndex, state.boardType);

  let nextPlayers: PlayerState[] = state.players.map((p, idx) => {
    if (idx === playerIdx) {
      return {
        ...p,
        tokens: p.tokens.map((t) =>
          t.id === tokenId ? { ...t, progress: toProgress } : t
        ),
      };
    }

    if (landedGlobalIndex !== null && !isSafe) {
      let changed = false;
      const updatedTokens = p.tokens.map((t) => {
        if (t.progress >= 0 && t.progress <= state.outerStepsToGate) {
          const oppGlobal = getGlobalTrackIndex(
            p.armIndex,
            t.progress,
            state.boardType
          );
          if (oppGlobal === landedGlobalIndex) {
            captured.push({ color: p.color, tokenId: t.id });
            changed = true;
            return { ...t, progress: -1 };
          }
        }
        return t;
      });
      return changed ? { ...p, tokens: updatedTokens } : p;
    }

    return p;
  });

  const reachedHome = toProgress === state.goalProgress;
  let logs = state.logs;

  if (fromProgress === -1) {
    logs = appendLog(
      logs,
      makeLog(`${currentPlayer.name} deployed a token!`, 'info', currentPlayer.color)
    );
  }
  if (captured.length > 0) {
    const names = captured
      .map((c) => COLOR_PALETTES[c.color].name)
      .join(', ');
    logs = appendLog(
      logs,
      makeLog(
        `${currentPlayer.name} captured ${names}'s token! Bonus roll!`,
        'capture',
        currentPlayer.color
      )
    );
  }
  if (reachedHome) {
    logs = appendLog(
      logs,
      makeLog(
        `${currentPlayer.name} got a token HOME!`,
        'home',
        currentPlayer.color
      )
    );
  }

  let winners = [...state.winners];
  const updatedMover = nextPlayers[playerIdx];
  const moverFinishedAll = updatedMover.tokens.every(
    (t) => t.progress === state.goalProgress
  );

  if (moverFinishedAll && updatedMover.finishedRank === null) {
    const rank = winners.length + 1;
    winners.push(updatedMover.color);
    nextPlayers = nextPlayers.map((p, idx) =>
      idx === playerIdx ? { ...p, finishedRank: rank } : p
    );
    logs = appendLog(
      logs,
      makeLog(
        `${updatedMover.name} finished in #${rank} place!`,
        'win',
        updatedMover.color
      )
    );
  }

  const remainingPlayers = nextPlayers.filter((p) => p.finishedRank === null);
  if (remainingPlayers.length <= 1) {
    if (remainingPlayers.length === 1) {
      const last = remainingPlayers[0];
      const finalRank = winners.length + 1;
      winners.push(last.color);
      nextPlayers = nextPlayers.map((p) =>
        p.id === last.id ? { ...p, finishedRank: finalRank } : p
      );
    }

    return {
      ...state,
      players: nextPlayers,
      winners,
      phase: 'finished',
      legalTokenIds: [],
      consecutiveSixes: 0,
      lastMove: {
        playerColor: currentPlayer.color,
        tokenId,
        fromProgress,
        toProgress,
        captured,
        reachedHome,
      },
      logs,
    };
  }

  const earnedBonusRoll =
    !moverFinishedAll &&
    (state.diceValue === 6 || captured.length > 0 || reachedHome);

  const nextTurnIndex = earnedBonusRoll
    ? playerIdx
    : getNextActiveTurnIndex(nextPlayers, playerIdx);

  return {
    ...state,
    players: nextPlayers,
    winners,
    currentTurnIndex: nextTurnIndex,
    phase: 'roll',
    legalTokenIds: [],
    consecutiveSixes: earnedBonusRoll ? state.consecutiveSixes : 0,
    lastMove: {
      playerColor: currentPlayer.color,
      tokenId,
      fromProgress,
      toProgress,
      captured,
      reachedHome,
    },
    logs,
  };
}
