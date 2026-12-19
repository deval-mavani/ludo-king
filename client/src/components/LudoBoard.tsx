import React, { useMemo } from 'react';
import {
  COLOR_PALETTES,
  getBoardGeometry,
  getTokenPoint,
  type Point,
} from '@shared/board';
import type { GameState, PlayerColor } from '@shared/types';

interface LudoBoardProps {
  game: GameState;
  localPlayerId: string;
  onTokenClick: (tokenId: number) => void;
}

function ptsToString(pts: Point[]): string {
  return pts.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ');
}

function starPath(cx: number, cy: number, outerR: number, innerR: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push(`${(cx + r * Math.cos(angle)).toFixed(2)},${(cy + r * Math.sin(angle)).toFixed(2)}`);
  }
  return `M ${pts.join(' L ')} Z`;
}

interface RenderToken {
  key: string;
  playerId: string;
  color: PlayerColor;
  tokenId: number;
  x: number;
  y: number;
  scale: number;
  isLegal: boolean;
  isCurrentTurn: boolean;
}

export const LudoBoard: React.FC<LudoBoardProps> = ({
  game,
  localPlayerId,
  onTokenClick,
}) => {
  const geo = useMemo(() => getBoardGeometry(game.boardType), [game.boardType]);
  const activeColors = useMemo(
    () => new Set(game.players.map((p) => p.color)),
    [game.players]
  );

  const currentPlayer = game.players[game.currentTurnIndex];
  const canLocalMove =
    game.phase === 'move' &&
    currentPlayer &&
    !currentPlayer.isBot &&
    currentPlayer.id === localPlayerId;

  // Compute token positions and fan out overlapping tokens on the same cell
  const renderedTokens = useMemo<RenderToken[]>(() => {
    const raw: {
      key: string;
      playerId: string;
      color: PlayerColor;
      tokenId: number;
      pt: Point;
      isLegal: boolean;
      isCurrentTurn: boolean;
    }[] = [];

    for (const player of game.players) {
      const isTurn = currentPlayer?.id === player.id;
      for (const token of player.tokens) {
        const pt = getTokenPoint(
          game.boardType,
          player.armIndex,
          token.id,
          token.progress
        );
        const isLegal =
          Boolean(canLocalMove) &&
          isTurn &&
          game.legalTokenIds.includes(token.id);
        raw.push({
          key: `${player.color}-${token.id}`,
          playerId: player.id,
          color: player.color,
          tokenId: token.id,
          pt,
          isLegal,
          isCurrentTurn: isTurn,
        });
      }
    }

    // Group by rounded cell coordinates
    const groups = new Map<string, typeof raw>();
    for (const item of raw) {
      const gk = `${Math.round(item.pt.x)},${Math.round(item.pt.y)}`;
      const arr = groups.get(gk) ?? [];
      arr.push(item);
      groups.set(gk, arr);
    }

    const result: RenderToken[] = [];
    for (const group of groups.values()) {
      if (group.length === 1) {
        const item = group[0];
        result.push({
          key: item.key,
          playerId: item.playerId,
          color: item.color,
          tokenId: item.tokenId,
          x: item.pt.x,
          y: item.pt.y,
          scale: 1,
          isLegal: item.isLegal,
          isCurrentTurn: item.isCurrentTurn,
        });
      } else {
        const spread = group.length <= 4 ? 7.5 : 9.5;
        const scale = group.length === 2 ? 0.82 : group.length <= 4 ? 0.72 : 0.62;
        group.forEach((item, idx) => {
          const angle = (idx * 2 * Math.PI) / group.length - Math.PI / 4;
          result.push({
            key: item.key,
            playerId: item.playerId,
            color: item.color,
            tokenId: item.tokenId,
            x: item.pt.x + spread * Math.cos(angle),
            y: item.pt.y + spread * Math.sin(angle),
            scale,
            isLegal: item.isLegal,
            isCurrentTurn: item.isCurrentTurn,
          });
        });
      }
    }

    // Sort so non-legal tokens render below legal clickable tokens
    result.sort((a, b) => {
      if (a.isLegal !== b.isLegal) return a.isLegal ? 1 : -1;
      if (a.isCurrentTurn !== b.isCurrentTurn) return a.isCurrentTurn ? 1 : -1;
      return a.key.localeCompare(b.key);
    });

    return result;
  }, [game, currentPlayer, canLocalMove]);

  const baseTokenRadius = game.boardType === '4p' ? 13 : 11;

  // 6P outer 12-gon perimeter (for crisp board frame)
  const hexBoardPerimeter = useMemo(() => {
    if (game.boardType !== '6p') return '';
    const pts: Point[] = [];
    for (let k = 0; k < 6; k++) {
      const prevYard = geo.arms[(k + 5) % 6].yardPolygon;
      const currYard = geo.arms[k].yardPolygon;
      // prevYard[2] = tipLeft(k), currYard[1] = tipRight(k)
      pts.push(prevYard[2], currYard[1]);
    }
    return ptsToString(pts);
  }, [game.boardType, geo]);

  return (
    <div className="relative flex w-full items-center justify-center">
      <svg
        viewBox={`0 0 ${geo.viewBoxSize} ${geo.viewBoxSize}`}
        className="h-auto w-full max-w-[660px] select-none drop-shadow-[0_20px_50px_rgba(0,0,0,0.65)]"
      >
        <defs>
          <filter id="token-shadow" x="-40%" y="-40%" width="180%" height="180%">
            <feDropShadow dx="0" dy="2" stdDeviation="2" floodColor="#000000" floodOpacity="0.45" />
          </filter>
        </defs>

        {/* Board Base Frame */}
        {game.boardType === '4p' ? (
          <rect
            x="0"
            y="0"
            width={geo.viewBoxSize}
            height={geo.viewBoxSize}
            rx="22"
            fill="#F8FAFC"
            stroke="#334155"
            strokeWidth="4"
          />
        ) : (
          <polygon
            points={hexBoardPerimeter}
            fill="#F8FAFC"
            stroke="#334155"
            strokeWidth="6"
            strokeLinejoin="round"
          />
        )}

        {/* Yards (Player Home Bases) */}
        {geo.arms.map((arm) => {
          const palette = COLOR_PALETTES[arm.color];
          const isOccupied = activeColors.has(arm.color);
          const isTurn = currentPlayer?.color === arm.color;

          return (
            <g
              key={`yard-${arm.armIndex}`}
              opacity={isOccupied ? 1 : 0.42}
            >
              {game.boardType === '4p' ? (
                <>
                  <polygon
                    points={ptsToString(arm.yardPolygon)}
                    fill={palette.primary}
                    stroke="#1E293B"
                    strokeWidth="2"
                  />
                  <rect
                    x={arm.yardCenter.x - 82}
                    y={arm.yardCenter.y - 82}
                    width="164"
                    height="164"
                    rx="22"
                    fill="#FFFFFF"
                    stroke={isTurn ? '#FBBF24' : palette.dark}
                    strokeWidth={isTurn ? 5 : 2.5}
                  />
                </>
              ) : (
                <>
                  <polygon
                    points={ptsToString(arm.yardPolygon)}
                    fill={palette.primary}
                    stroke="#1E293B"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />
                  <circle
                    cx={arm.yardCenter.x}
                    cy={arm.yardCenter.y}
                    r="44"
                    fill="#FFFFFF"
                    stroke={isTurn ? '#FBBF24' : palette.dark}
                    strokeWidth={isTurn ? 5 : 2.5}
                  />
                </>
              )}

              {/* 4 Token Sockets */}
              {arm.yardTokenCenters.map((slot, i) => (
                <circle
                  key={`slot-${arm.armIndex}-${i}`}
                  cx={slot.x}
                  cy={slot.y}
                  r={game.boardType === '4p' ? 18 : 13}
                  fill={palette.light}
                  stroke={palette.primary}
                  strokeWidth="2"
                />
              ))}

              {/* Turn indicator badge on yard */}
              {isTurn && (
                <circle
                  cx={arm.yardCenter.x}
                  cy={arm.yardCenter.y}
                  r={game.boardType === '4p' ? 10 : 7}
                  fill={palette.primary}
                  opacity="0.3"
                />
              )}
            </g>
          );
        })}

        {/* Outer Track Cells */}
        {geo.trackCells.map((cell) => {
          const startPalette = cell.startColor
            ? COLOR_PALETTES[cell.startColor]
            : null;
          const fill = startPalette
            ? startPalette.primary
            : cell.isStar
            ? '#FEF3C7'
            : '#FFFFFF';

          const half = cell.size / 2;

          return (
            <g
              key={`cell-${cell.index}`}
              transform={`translate(${cell.center.x}, ${cell.center.y}) rotate(${cell.angleDeg})`}
            >
              <rect
                x={-half}
                y={-half}
                width={cell.size}
                height={cell.size}
                fill={fill}
                stroke="#94A3B8"
                strokeWidth="1.2"
              />

              {/* Star safe square icon */}
              {cell.isStar && (
                <path
                  d={starPath(0, 0, cell.size * 0.34, cell.size * 0.15)}
                  fill="#F59E0B"
                  stroke="#B45309"
                  strokeWidth="1"
                />
              )}

              {/* Start square emblem */}
              {cell.startColor && (
                <path
                  d={starPath(0, 0, cell.size * 0.32, cell.size * 0.14)}
                  fill="#FFFFFF"
                  opacity="0.92"
                />
              )}

              {/* Gate arrow pointing into home stretch */}
              {cell.isGateForColor && (
                <path
                  d={
                    game.boardType === '4p'
                      ? (() => {
                          // Rotate arrow by arm's arrowAngleDeg (in 4p cells have angleDeg=0)
                          return 'M -6 -4 L 2 -4 L 2 -8 L 9 0 L 2 8 L 2 4 L -6 4 Z';
                        })()
                      : // In 6p, cell's local -y points outward and +y points inward toward center
                        'M -4 -6 L 4 -6 L 4 1 L 8 1 L 0 8 L -8 1 L -4 1 Z'
                  }
                  transform={
                    game.boardType === '4p'
                      ? `rotate(${
                          geo.arms.find((a) => a.color === cell.isGateForColor)
                            ?.arrowAngleDeg ?? 0
                        })`
                      : undefined
                  }
                  fill={COLOR_PALETTES[cell.isGateForColor].primary}
                  opacity="0.78"
                />
              )}
            </g>
          );
        })}

        {/* Colored Home Stretch Lanes (5 cells per arm) */}
        {geo.arms.map((arm) => {
          const palette = COLOR_PALETTES[arm.color];
          const angleDeg =
            game.boardType === '4p'
              ? 0
              : ((-Math.PI / 2 + (arm.armIndex * Math.PI) / 3) * 180) / Math.PI + 90;
          const half = geo.cellSize / 2;

          return arm.homeCells.map((pt, idx) => (
            <g
              key={`home-${arm.armIndex}-${idx}`}
              transform={`translate(${pt.x}, ${pt.y}) rotate(${angleDeg})`}
            >
              <rect
                x={-half}
                y={-half}
                width={geo.cellSize}
                height={geo.cellSize}
                fill={palette.primary}
                stroke="#FFFFFF"
                strokeWidth="1.4"
              />
            </g>
          ));
        })}

        {/* Center Home Goal Triangles */}
        <g>
          {geo.arms.map((arm) => {
            const palette = COLOR_PALETTES[arm.color];
            return (
              <polygon
                key={`goal-${arm.armIndex}`}
                points={ptsToString(arm.goalPolygon)}
                fill={palette.primary}
                stroke="#1E293B"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
            );
          })}

          {/* Center Crown Emblem */}
          <circle
            cx={geo.center.x}
            cy={geo.center.y}
            r={game.boardType === '4p' ? 18 : 22}
            fill="#FEF3C7"
            stroke="#B45309"
            strokeWidth="2.2"
          />
          <path
            d={`M ${geo.center.x - 9} ${geo.center.y + 6} L ${geo.center.x - 11} ${geo.center.y - 5} L ${geo.center.x - 4} ${geo.center.y} L ${geo.center.x} ${geo.center.y - 8} L ${geo.center.x + 4} ${geo.center.y} L ${geo.center.x + 11} ${geo.center.y - 5} L ${geo.center.x + 9} ${geo.center.y + 6} Z`}
            fill="#F59E0B"
            stroke="#92400E"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
        </g>

        {/* Active Tokens */}
        {renderedTokens.map((tok) => {
          const palette = COLOR_PALETTES[tok.color];
          const r = baseTokenRadius * tok.scale;

          return (
            <g
              key={tok.key}
              className={`token-glide ${tok.isLegal ? 'cursor-pointer' : ''}`}
              style={{
                transform: `translate(${tok.x}px, ${tok.y}px)`,
              }}
              onClick={() => {
                if (tok.isLegal) onTokenClick(tok.tokenId);
              }}
            >
              {/* Pulsing Halo for Legal Moves */}
              {tok.isLegal && (
                <circle
                  cx={0}
                  cy={0}
                  r={r + 6}
                  fill="none"
                  stroke="#FBBF24"
                  strokeWidth="3.5"
                  className="animate-token-pulse"
                />
              )}

              {/* Invisible enlarged hit area for easy clicking */}
              {tok.isLegal && <circle cx={0} cy={0} r={r + 9} fill="transparent" />}

              {/* Token Pawn Body */}
              <g filter="url(#token-shadow)">
                <circle
                  cx={0}
                  cy={0}
                  r={r}
                  fill={palette.dark}
                  stroke="#FFFFFF"
                  strokeWidth={tok.isLegal ? 2.8 : 2}
                />
                <circle cx={0} cy={-1} r={r * 0.72} fill={palette.primary} />
                <circle
                  cx={-r * 0.22}
                  cy={-r * 0.26}
                  r={r * 0.24}
                  fill="#FFFFFF"
                  opacity="0.55"
                />
              </g>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
