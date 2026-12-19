import React, { useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Crown,
  LogOut,
  Play,
  Plus,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { COLOR_PALETTES } from '@shared/board';
import type { PlayerColor, RoomState } from '@shared/types';

interface RoomLobbyProps {
  room: RoomState;
  localPlayerId: string;
  error: string | null;
  onSelectSeat: (color: PlayerColor) => void;
  onAddBot: (color?: PlayerColor) => void;
  onRemoveBot: (color: PlayerColor) => void;
  onStartGame: () => void;
  onLeaveRoom: () => void;
}

export const RoomLobby: React.FC<RoomLobbyProps> = ({
  room,
  localPlayerId,
  error,
  onSelectSeat,
  onAddBot,
  onRemoveBot,
  onStartGame,
  onLeaveRoom,
}) => {
  const [copied, setCopied] = useState(false);
  const isHost = room.hostId === localPlayerId;
  const occupiedCount = room.seats.filter((s) => s.playerId !== null).length;
  const openCount = room.seats.length - occupiedCount;

  const copyCode = () => {
    navigator.clipboard?.writeText(room.code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const fillWithBots = () => {
    room.seats.forEach((seat) => {
      if (seat.playerId === null) {
        onAddBot(seat.color);
      }
    });
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-4xl flex-col px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-extrabold text-white">Match Lobby</h1>
            <span className="rounded-full bg-amber-400/15 px-3 py-0.5 text-xs font-bold text-amber-300">
              {room.maxPlayers} Players •{' '}
              {room.boardType === '6p' ? 'Hexagonal 6-Arm' : 'Classic 4-Arm'}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-400">
            Share the room code with friends or add AI bots to open seats.
          </p>
        </div>

        <button
          type="button"
          onClick={onLeaveRoom}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-semibold text-slate-300 transition hover:border-rose-500/50 hover:text-rose-300"
        >
          <LogOut className="h-4 w-4" /> Leave Room
        </button>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      )}

      {/* Room Code Banner */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
        <div>
          <div className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
            Invite Room Code
          </div>
          <div className="mt-1 font-mono text-3xl font-black tracking-[0.22em] text-amber-400">
            {room.code}
          </div>
        </div>
        <button
          type="button"
          onClick={copyCode}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-slate-800 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-slate-700"
        >
          {copied ? (
            <>
              <Check className="h-4 w-4 text-emerald-400" /> Copied!
            </>
          ) : (
            <>
              <Copy className="h-4 w-4" /> Copy Code
            </>
          )}
        </button>
      </div>

      {/* Seats Grid */}
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {room.seats.map((seat) => {
          const palette = COLOR_PALETTES[seat.color];
          const isMe = seat.playerId === localPlayerId;
          const isSeatHost = seat.playerId === room.hostId;
          const isEmpty = seat.playerId === null;

          return (
            <div
              key={seat.color}
              className={`relative flex flex-col justify-between rounded-2xl border p-4 transition ${
                isMe
                  ? 'border-amber-400/70 bg-slate-900 shadow-lg'
                  : 'border-slate-800 bg-slate-900/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className="h-5 w-5 rounded-full border-2 border-white shadow"
                    style={{ backgroundColor: palette.primary }}
                  />
                  <span className="font-bold text-white">{palette.name}</span>
                </div>

                <div className="flex items-center gap-1.5">
                  {isSeatHost && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                      <Crown className="h-3 w-3" /> HOST
                    </span>
                  )}
                  {isMe && (
                    <span className="rounded-full bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                      YOU
                    </span>
                  )}
                  {seat.isBot && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-purple-500/20 px-2 py-0.5 text-[10px] font-bold text-purple-300">
                      <Bot className="h-3 w-3" /> BOT
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2">
                {isEmpty ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onSelectSeat(seat.color)}
                      className="cursor-pointer text-xs font-semibold text-sky-400 hover:underline"
                    >
                      Switch to {palette.name}
                    </button>
                    {isHost && (
                      <button
                        type="button"
                        onClick={() => onAddBot(seat.color)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add Bot
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    <span className="truncate text-sm font-semibold text-slate-200">
                      {seat.name}
                    </span>
                    {isHost && seat.isBot && (
                      <button
                        type="button"
                        onClick={() => onRemoveBot(seat.color)}
                        className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-500/15 hover:text-rose-300"
                        title="Remove Bot"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Host Controls */}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
        <div className="text-sm text-slate-300">
          <span className="font-bold text-white">{occupiedCount}</span> of{' '}
          <span className="font-bold text-white">{room.seats.length}</span> seats
          filled (minimum 2 to start)
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {isHost && openCount > 0 && (
            <button
              type="button"
              onClick={fillWithBots}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-bold text-slate-200 transition hover:bg-slate-700"
            >
              <UserPlus className="h-4 w-4" /> Fill Empty with Bots
            </button>
          )}

          {isHost ? (
            <button
              type="button"
              disabled={occupiedCount < 2}
              onClick={onStartGame}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-6 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Play className="h-4 w-4 fill-current" /> Start Match
            </button>
          ) : (
            <div className="rounded-xl bg-slate-800 px-4 py-2.5 text-sm font-semibold text-slate-300">
              Waiting for host to start...
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
