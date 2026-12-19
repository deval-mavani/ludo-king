import React from 'react';
import { COLOR_PALETTES } from '@shared/board';
import type { PlayerColor } from '@shared/types';

interface DiceProps {
  value: number | null;
  color: PlayerColor;
  canRoll: boolean;
  rolling: boolean;
  onRoll: () => void;
}

const PIP_POSITIONS: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [28, 28],
    [50, 50],
    [72, 72],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [28, 28],
    [72, 28],
    [50, 50],
    [28, 72],
    [72, 72],
  ],
  6: [
    [28, 24],
    [72, 24],
    [28, 50],
    [72, 50],
    [28, 76],
    [72, 76],
  ],
};

export const Dice: React.FC<DiceProps> = ({
  value,
  color,
  canRoll,
  rolling,
  onRoll,
}) => {
  const palette = COLOR_PALETTES[color];
  const displayVal = value ?? 6;
  const pips = PIP_POSITIONS[displayVal] ?? PIP_POSITIONS[6];

  return (
    <button
      type="button"
      onClick={canRoll ? onRoll : undefined}
      disabled={!canRoll}
      aria-label={canRoll ? 'Roll dice' : `Dice showing ${displayVal}`}
      className={`group relative flex h-20 w-20 items-center justify-center rounded-2xl border-2 transition-all duration-200 ${
        canRoll
          ? 'cursor-pointer shadow-lg hover:-translate-y-0.5 hover:scale-105 active:scale-95'
          : 'cursor-default opacity-90'
      } ${rolling ? 'animate-dice-tumble' : ''}`}
      style={{
        borderColor: palette.primary,
        backgroundColor: '#FFFFFF',
        boxShadow: canRoll
          ? `0 0 0 4px ${palette.primary}33, 0 10px 24px -6px ${palette.primary}88`
          : '0 6px 16px rgba(0,0,0,0.35)',
      }}
    >
      <svg viewBox="0 0 100 100" className="h-16 w-16">
        <rect
          x="6"
          y="6"
          width="88"
          height="88"
          rx="18"
          fill="#F8FAFC"
          stroke="#E2E8F0"
          strokeWidth="3"
        />
        {pips.map(([cx, cy], idx) => (
          <circle
            key={idx}
            cx={cx}
            cy={cy}
            r={displayVal === 1 ? 11 : 8.5}
            fill={displayVal === 6 || displayVal === 1 ? palette.primary : '#1E293B'}
          />
        ))}
      </svg>
      {canRoll && !rolling && (
        <span
          className="absolute -bottom-2.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold tracking-wider uppercase shadow"
          style={{
            backgroundColor: palette.primary,
            color: palette.textOnPrimary,
          }}
        >
          Roll
        </span>
      )}
    </button>
  );
};
