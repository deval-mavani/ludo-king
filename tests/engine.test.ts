import { describe, expect, it } from 'vitest';
import {
  getBoardGeometry,
  getBoardMetrics,
  getGlobalTrackIndex,
  getSeatsConfig,
  isSafeTrackIndex,
} from '../shared/board.js';
import {
  applyMove,
  createInitialGameState,
  rollDice,
} from '../shared/engine.js';
import type { LobbySeat } from '../shared/types.js';

function makeSeats(
  maxPlayers: 2 | 3 | 4 | 5 | 6,
  boardType: '4p' | '6p'
): LobbySeat[] {
  return getSeatsConfig(maxPlayers, boardType).map((cfg, idx) => ({
    armIndex: cfg.armIndex,
    color: cfg.color,
    playerId: `p-${idx}`,
    name: `Player ${idx + 1}`,
    isBot: false,
    connected: true,
    ready: true,
  }));
}

describe('Board geometry & track metrics', () => {
  it('produces 52 distinct outer cells for 4p and 78 for 6p', () => {
    const geo4 = getBoardGeometry('4p');
    expect(geo4.trackCells).toHaveLength(52);
    const coords4 = new Set(
      geo4.trackCells.map((c) => `${Math.round(c.center.x)},${Math.round(c.center.y)}`)
    );
    expect(coords4.size).toBe(52);

    const geo6 = getBoardGeometry('6p');
    expect(geo6.trackCells).toHaveLength(78);
    const coords6 = new Set(
      geo6.trackCells.map((c) => `${Math.round(c.center.x)},${Math.round(c.center.y)}`)
    );
    expect(coords6.size).toBe(78);
  });

  it('wraps outer track onto player home gate at outerStepsToGate', () => {
    for (const boardType of ['4p', '6p'] as const) {
      const { outerStepsToGate, numArms } = getBoardMetrics(boardType);
      for (let arm = 0; arm < numArms; arm++) {
        const gateTrackIdx = getGlobalTrackIndex(arm, outerStepsToGate, boardType);
        expect(gateTrackIdx).toBe(arm * 13 + 6);
      }
    }
  });
});

describe('Ludo game engine rules (2–6 players)', () => {
  it('requires a 6 to deploy from base and grants bonus roll', () => {
    let state = createInitialGameState('6p', makeSeats(6, '6p'));
    expect(state.players).toHaveLength(6);
    expect(state.goalProgress).toBe(82);

    // Rolling 4 with all tokens in base skips turn to player 1
    state = rollDice(state, 4);
    expect(state.phase).toBe('roll');
    expect(state.currentTurnIndex).toBe(1);

    // Player 1 rolls 6 -> can move any of 4 tokens
    state = rollDice(state, 6);
    expect(state.phase).toBe('move');
    expect(state.legalTokenIds).toEqual([0, 1, 2, 3]);

    // Deploy token 0 -> moves to progress 0 and keeps turn (bonus roll)
    state = applyMove(state, 0);
    expect(state.players[1].tokens[0].progress).toBe(0);
    expect(state.currentTurnIndex).toBe(1);
    expect(state.phase).toBe('roll');
  });

  it('forfeits turn on three consecutive 6s', () => {
    let state = createInitialGameState('4p', makeSeats(4, '4p'));
    state = rollDice(state, 6);
    state = applyMove(state, 0);
    expect(state.consecutiveSixes).toBe(1);

    state = rollDice(state, 6);
    state = applyMove(state, 0);
    expect(state.consecutiveSixes).toBe(2);

    // 3rd six forfeits turn to player 1
    state = rollDice(state, 6);
    expect(state.currentTurnIndex).toBe(1);
    expect(state.consecutiveSixes).toBe(0);
    expect(state.phase).toBe('roll');
  });

  it('captures opponent on unsafe cell in 6p board and spares on safe cells', () => {
    let state = createInitialGameState('6p', makeSeats(6, '6p'));
    // Place player 0's token 0 at progress 14 -> global (0*13 + 8 + 14) % 78 = 22 (local 9, unsafe!)
    // Place player 1's token 0 at progress 1 -> global (1*13 + 8 + 1) % 78 = 22!
    state.players[0].tokens[0].progress = 10;
    state.players[1].tokens[0].progress = 1;
    state.currentTurnIndex = 0;

    expect(isSafeTrackIndex(22, '6p')).toBe(false);

    state = rollDice(state, 4);
    state = applyMove(state, 0);

    expect(state.players[0].tokens[0].progress).toBe(14);
    expect(state.players[1].tokens[0].progress).toBe(-1); // captured back to base!
    expect(state.lastMove?.captured).toHaveLength(1);
    expect(state.currentTurnIndex).toBe(0); // bonus roll for capture!

    // Now test safe square: player 1's start square is global 21 (safe)
    state.players[1].tokens[1].progress = 0; // global 21
    state.players[0].tokens[1].progress = 11; // 11 + 2 = 13 -> global (8 + 13) % 78 = 21
    state.currentTurnIndex = 0;
    state = rollDice(state, 2);
    state = applyMove(state, 1);

    expect(state.players[1].tokens[1].progress).toBe(0); // NOT captured on start square!
    expect(state.lastMove?.captured).toHaveLength(0);
    expect(state.currentTurnIndex).toBe(1);
  });

  it('requires exact roll to enter home and declares winner when all 4 reach goal', () => {
    let state = createInitialGameState('6p', makeSeats(5, '6p'));
    expect(state.players).toHaveLength(5);

    // Put 3 tokens of player 0 at goal (82) and 4th token at 80 (needs 2)
    state.players[0].tokens[0].progress = 82;
    state.players[0].tokens[1].progress = 82;
    state.players[0].tokens[2].progress = 82;
    state.players[0].tokens[3].progress = 80;

    // Roll 4 -> cannot overshoot 82 -> no legal moves
    state = rollDice(state, 4);
    expect(state.currentTurnIndex).toBe(1);

    // Back to player 0 rolling 2 -> wins 1st place!
    state.currentTurnIndex = 0;
    state = rollDice(state, 2);
    expect(state.legalTokenIds).toEqual([3]);
    state = applyMove(state, 3);

    expect(state.players[0].finishedRank).toBe(1);
    expect(state.winners).toEqual([state.players[0].color]);
    expect(state.phase).toBe('roll'); // game continues for 2nd..5th places
    expect(state.currentTurnIndex).toBe(1);
  });
});
