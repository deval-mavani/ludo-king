import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Crown,
  LogOut,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { COLOR_PALETTES } from '@shared/board';
import type { RoomState } from '@shared/types';
import { soundFX } from '../utils/sound';
import { Dice } from './Dice';
import { LudoBoard } from './LudoBoard';

interface GameViewProps {
  room: RoomState;
  localPlayerId: string;
  onRollDice: () => void;
  onMoveToken: (tokenId: number) => void;
  onPlayAgain: () => void;
  onLeaveRoom: () => void;
}

export const GameView: React.FC<GameViewProps> = ({
  room,
  localPlayerId,
  onRollDice,
  onMoveToken,
  onPlayAgain,
  onLeaveRoom,
}) => {
  const game = room.game!;
  const [muted, setMuted] = useState(false);
  const [rollingAnim, setRollingAnim] = useState(false);
  const prevLogIdRef = useRef<string | null>(null);

  const currentPlayer = game.players[game.currentTurnIndex];
  const isLocalTurn =
    currentPlayer && !currentPlayer.isBot && currentPlayer.id === localPlayerId;
  const canRoll = isLocalTurn && game.phase === 'roll';
  const isHost = room.hostId === localPlayerId;

  useEffect(() => {
    const latest = game.logs[game.logs.length - 1];
    if (!latest || latest.id === prevLogIdRef.current) return;
    prevLogIdRef.current = latest.id;

    if (latest.type === 'roll') {
      soundFX.playRoll();
      setRollingAnim(true);
      const t = setTimeout(() => setRollingAnim(false), 360);
      return () => clearTimeout(t);
    }
    if (latest.type === 'capture') {
      soundFX.playCapture();
    } else if (latest.type === 'home') {
      soundFX.playHome();
    } else if (latest.type === 'win') {
      soundFX.playWin();
    } else if (game.lastMove) {
      soundFX.playMove();
    }
  }, [game.logs, game.lastMove]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundFX.muted = next;
  };

  const activePalette = COLOR_PALETTES[currentPlayer?.color ?? 'red'];

  return (
    <div className="mx-auto flex min-h-screen max-w-7xl flex-col px-3 py-4 sm:px-6">
      {/* Top Bar */}
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/80 px-4 py-2.5">
        <div className="flex items-center gap-3">
          <Crown className="h-5 w-5 text-amber-400" />
          <span className="font-bold text-white">Ludo King</span>
          <span className="rounded-lg bg-slate-800 px-2.5 py-0.5 font-mono text-xs font-bold tracking-wider text-amber-300">
            {room.code}
          </span>
          <span className="hidden rounded-lg bg-slate-800/80 px-2.5 py-0.5 text-xs text-slate-300 sm:inline">
            {game.boardType === '6p' ? 'Hexagonal 6-Arm' : 'Classic 4-Arm'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleMute}
            className="cursor-pointer rounded-xl border border-slate-700 bg-slate-800 p-2 text-slate-300 transition hover:text-white"
            title={muted ? 'Unmute sounds' : 'Mute sounds'}
          >
            {muted ? (
              <VolumeX className="h-4 w-4" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={onLeaveRoom}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:border-rose-500/50 hover:text-rose-300"
          >
            <LogOut className="h-3.5 w-3.5" /> Leave
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="grid flex-1 items-start gap-6 lg:grid-cols-[1fr_360px]">
        {/* Board Area */}
        <div className="flex items-center justify-center rounded-3xl border border-slate-800/80 bg-slate-900/40 p-3 sm:p-5">
          <LudoBoard
            game={game}
            localPlayerId={localPlayerId}
            onTokenClick={onMoveToken}
          />
        </div>

        {/* Sidebar Controls & Info */}
        <aside className="flex flex-col gap-4">
          {/* Active Turn & Dice Card */}
          <div
            className="rounded-2xl border-2 bg-slate-900/90 p-5 shadow-xl transition-colors"
            style={{ borderColor: `${activePalette.primary}88` }}
          >
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                  {game.phase === 'finished' ? 'Match Finished' : 'Current Turn'}
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <span
                    className="h-3.5 w-3.5 shrink-0 rounded-full border border-white"
                    style={{ backgroundColor: activePalette.primary }}
                  />
                  <span className="truncate text-lg font-extrabold text-white">
                    {currentPlayer?.name}
                  </span>
                </div>
                <p className="mt-1.5 text-xs font-medium text-slate-300">
                  {game.phase === 'finished'
                    ? 'All rankings decided!'
                    : isLocalTurn
                    ? game.phase === 'roll'
                      ? 'Your turn — click the die to roll!'
                      : 'Select a glowing token on the board!'
                    : currentPlayer?.isBot
                    ? 'Bot is thinking...'
                    : `Waiting for ${currentPlayer?.name}...`}
                </p>
              </div>

              <Dice
                value={game.diceValue}
                color={currentPlayer?.color ?? 'red'}
                canRoll={canRoll}
                rolling={rollingAnim}
                onRoll={onRollDice}
              />
            </div>

            {game.consecutiveSixes > 0 && game.phase !== 'finished' && (
              <div className="mt-3 rounded-lg bg-amber-400/10 px-3 py-1.5 text-xs font-semibold text-amber-300">
                Six streak: {game.consecutiveSixes}/3 (3rd six forfeits turn)
              </div>
            )}
          </div>

          {/* Players List */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
            <h2 className="mb-3 text-xs font-bold tracking-wider text-slate-400 uppercase">
              Players ({game.players.length})
            </h2>
            <div className="space-y-2">
              {game.players.map((p, idx) => {
                const pal = COLOR_PALETTES[p.color];
                const isTurn =
                  game.phase !== 'finished' && idx === game.currentTurnIndex;
                const homeCount = p.tokens.filter(
                  (t) => t.progress === game.goalProgress
                ).length;

                return (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 transition ${
                      isTurn
                        ? 'border-amber-400/70 bg-slate-800/90'
                        : 'border-slate-800 bg-slate-950/50'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="h-4 w-4 shrink-0 rounded-full border border-white"
                        style={{ backgroundColor: pal.primary }}
                      />
                      <span className="truncate text-sm font-bold text-white">
                        {p.name}
                      </span>
                      {p.id === localPlayerId && (
                        <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
                          YOU
                        </span>
                      )}
                      {p.isBot && (
                        <Bot className="h-3.5 w-3.5 shrink-0 text-purple-400" />
                      )}
                      {!p.connected && !p.isBot && (
                        <span className="text-[10px] font-semibold text-rose-400">
                          (offline)
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {p.finishedRank !== null ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2 py-0.5 text-xs font-bold text-amber-300">
                          <Trophy className="h-3 w-3" /> #{p.finishedRank}
                        </span>
                      ) : (
                        <div className="flex items-center gap-1">
                          {[0, 1, 2, 3].map((dot) => (
                            <span
                              key={dot}
                              className="h-2.5 w-2.5 rounded-full border"
                              style={{
                                backgroundColor:
                                  dot < homeCount ? pal.primary : 'transparent',
                                borderColor: pal.primary,
                              }}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Activity Log */}
          <div className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
            <h2 className="mb-2.5 text-xs font-bold tracking-wider text-slate-400 uppercase">
              Match Feed
            </h2>
            <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1 text-xs">
              {[...game.logs].reverse().map((entry) => {
                const pal = entry.color ? COLOR_PALETTES[entry.color] : null;
                return (
                  <div
                    key={entry.id}
                    className="flex items-start gap-2 rounded-lg bg-slate-950/60 px-2.5 py-1.5 text-slate-300"
                  >
                    {pal && (
                      <span
                        className="mt-1 h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: pal.primary }}
                      />
                    )}
                    <span>{entry.text}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </aside>
      </div>

      {/* Victory Podium Modal */}
      {game.phase === 'finished' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-amber-400/40 bg-slate-900 p-6 text-center shadow-2xl">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-400">
              <Trophy className="h-8 w-8" />
            </div>
            <h2 className="text-2xl font-black text-white">Match Complete!</h2>
            <p className="mt-1 text-sm text-slate-400">Final Standings</p>

            <div className="mt-5 space-y-2 text-left">
              {game.winners.map((color, idx) => {
                const p = game.players.find((pl) => pl.color === color)!;
                const pal = COLOR_PALETTES[color];
                return (
                  <div
                    key={color}
                    className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-2.5"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-sm font-black text-amber-400">
                        #{idx + 1}
                      </span>
                      <span
                        className="h-3.5 w-3.5 rounded-full border border-white"
                        style={{ backgroundColor: pal.primary }}
                      />
                      <span className="font-bold text-white">{p?.name}</span>
                    </div>
                    {idx === 0 && (
                      <span className="rounded-full bg-amber-400/20 px-2.5 py-0.5 text-xs font-bold text-amber-300">
                        WINNER
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={onLeaveRoom}
                className="flex-1 cursor-pointer rounded-xl border border-slate-700 bg-slate-800 py-2.5 text-sm font-bold text-slate-200 hover:bg-slate-700"
              >
                Exit
              </button>
              {isHost && (
                <button
                  type="button"
                  onClick={onPlayAgain}
                  className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 py-2.5 text-sm font-bold text-slate-950 hover:brightness-105"
                >
                  <RotateCcw className="h-4 w-4" /> Play Again
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
