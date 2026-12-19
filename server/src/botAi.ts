import { getGlobalTrackIndex, isSafeTrackIndex } from '../../shared/board.js';
import type { GameState } from '../../shared/types.js';

export function chooseBotToken(state: GameState): number | null {
  if (state.phase !== 'move' || state.diceValue === null) return null;
  if (state.legalTokenIds.length === 0) return null;
  if (state.legalTokenIds.length === 1) return state.legalTokenIds[0];

  const player = state.players[state.currentTurnIndex];
  const dice = state.diceValue;

  let bestTokenId = state.legalTokenIds[0];
  let bestScore = -Infinity;

  for (const tokenId of state.legalTokenIds) {
    const token = player.tokens.find((t) => t.id === tokenId);
    if (!token) continue;

    const from = token.progress;
    const to = from === -1 ? 0 : from + dice;
    let score = 0;

    // 1. Exact finish into center home goal
    if (to === state.goalProgress) {
      score += 500;
    }

    // 2. Deploying from base onto start square
    if (from === -1) {
      score += 220;
    }

    // 3. Entering safe home stretch
    if (from <= state.outerStepsToGate && to > state.outerStepsToGate && to < state.goalProgress) {
      score += 180;
    }

    // 4. Outer track evaluations (captures & safety)
    if (to >= 0 && to <= state.outerStepsToGate) {
      const targetGlobal = getGlobalTrackIndex(player.armIndex, to, state.boardType)!;
      const targetSafe = isSafeTrackIndex(targetGlobal, state.boardType);

      if (targetSafe) {
        score += 90;
      } else {
        // Check if landing here captures an opponent
        let captures = 0;
        for (const opp of state.players) {
          if (opp.color === player.color) continue;
          for (const oppToken of opp.tokens) {
            if (oppToken.progress >= 0 && oppToken.progress <= state.outerStepsToGate) {
              const oppGlobal = getGlobalTrackIndex(opp.armIndex, oppToken.progress, state.boardType);
              if (oppGlobal === targetGlobal) captures += 1;
            }
          }
        }
        if (captures > 0) {
          score += 360 * captures;
        }
      }

      // Penalty if destination is exposed just ahead of an opponent
      if (!targetSafe) {
        for (const opp of state.players) {
          if (opp.color === player.color || opp.finishedRank !== null) continue;
          for (const oppToken of opp.tokens) {
            if (oppToken.progress >= 0 && oppToken.progress <= state.outerStepsToGate) {
              const oppGlobal = getGlobalTrackIndex(opp.armIndex, oppToken.progress, state.boardType)!;
              const dist = (targetGlobal - oppGlobal + state.trackLength) % state.trackLength;
              if (dist >= 1 && dist <= 6) {
                score -= 65;
              }
            }
          }
        }
      }
    }

    // 5. Bonus if moving away from an unsafe square where an opponent is behind us
    if (from >= 0 && from <= state.outerStepsToGate) {
      const fromGlobal = getGlobalTrackIndex(player.armIndex, from, state.boardType)!;
      if (!isSafeTrackIndex(fromGlobal, state.boardType)) {
        for (const opp of state.players) {
          if (opp.color === player.color || opp.finishedRank !== null) continue;
          for (const oppToken of opp.tokens) {
            if (oppToken.progress >= 0 && oppToken.progress <= state.outerStepsToGate) {
              const oppGlobal = getGlobalTrackIndex(opp.armIndex, oppToken.progress, state.boardType)!;
              const dist = (fromGlobal - oppGlobal + state.trackLength) % state.trackLength;
              if (dist >= 1 && dist <= 6) {
                score += 75;
              }
            }
          }
        }
      } else {
        // Slight reluctance to leave a safe square unless capturing/advancing well
        score -= 20;
      }
    }

    // 6. Tie-breaker: prefer advancing furthest token
    score += to * 0.5;

    if (score > bestScore) {
      bestScore = score;
      bestTokenId = tokenId;
    }
  }

  return bestTokenId;
}
