import React, { useState } from 'react';
import {
  Crown,
  Users,
  Sparkles,
  LogIn,
  PlusCircle,
  Hexagon,
  Square,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { BoardType, RoomSummary } from '@shared/types';

interface HomeLobbyProps {
  connected: boolean;
  openRooms: RoomSummary[];
  error: string | null;
  onCreateRoom: (
    name: string,
    maxPlayers: 2 | 3 | 4 | 5 | 6,
    boardType: BoardType
  ) => Promise<unknown>;
  onJoinRoom: (code: string, name: string) => Promise<unknown>;
}

export const HomeLobby: React.FC<HomeLobbyProps> = ({
  connected,
  openRooms,
  error,
  onCreateRoom,
  onJoinRoom,
}) => {
  const [playerName, setPlayerName] = useState(
    () => sessionStorage.getItem('ludo_player_name') || 'Player'
  );
  const [maxPlayers, setMaxPlayers] = useState<2 | 3 | 4 | 5 | 6>(6);
  const [boardType, setBoardType] = useState<BoardType>('6p');
  const [joinCode, setJoinCode] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const effectiveBoard: BoardType = maxPlayers >= 5 ? '6p' : boardType;

  const handlePlayerCountSelect = (count: 2 | 3 | 4 | 5 | 6) => {
    setMaxPlayers(count);
    if (count >= 5) {
      setBoardType('6p');
    } else {
      setBoardType('4p');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!connected || submitting) return;
    setSubmitting(true);
    try {
      await onCreateRoom(playerName.trim() || 'Player', maxPlayers, effectiveBoard);
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!connected || submitting || !joinCode.trim()) return;
    setSubmitting(true);
    try {
      await onJoinRoom(joinCode.trim().toUpperCase(), playerName.trim() || 'Player');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-5xl flex-col px-4 py-8">
      {/* Header */}
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 shadow-lg shadow-amber-500/25">
            <Crown className="h-7 w-7" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              Ludo King <span className="text-amber-400">2–6P</span>
            </h1>
            <p className="text-sm text-slate-400">
              Real-time multiplayer with Classic 4-Arm &amp; Hexagonal 6-Arm boards
            </p>
          </div>
        </div>

        <div
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold ${
            connected
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
          }`}
        >
          {connected ? (
            <>
              <Wifi className="h-3.5 w-3.5" /> Server Connected
            </>
          ) : (
            <>
              <WifiOff className="h-3.5 w-3.5" /> Connecting...
            </>
          )}
        </div>
      </header>

      {error && (
        <div className="mb-6 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      )}

      {/* Player Name Bar */}
      <div className="mb-6 rounded-2xl border border-slate-800 bg-slate-900/70 p-4 backdrop-blur">
        <label className="mb-1.5 block text-xs font-semibold tracking-wider text-slate-400 uppercase">
          Your Display Name
        </label>
        <input
          type="text"
          maxLength={18}
          value={playerName}
          onChange={(e) => setPlayerName(e.target.value)}
          placeholder="Enter your name..."
          className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-2.5 text-base font-medium text-white outline-none transition focus:border-amber-400"
        />
      </div>

      {/* Main Grid: Create & Join */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Create Room */}
        <form
          onSubmit={handleCreate}
          className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/70 p-6 shadow-xl"
        >
          <div>
            <div className="mb-5 flex items-center gap-2.5">
              <PlusCircle className="h-5 w-5 text-amber-400" />
              <h2 className="text-lg font-bold text-white">Create Match Room</h2>
            </div>

            <div className="mb-5">
              <label className="mb-2 block text-xs font-semibold tracking-wider text-slate-400 uppercase">
                Number of Players
              </label>
              <div className="grid grid-cols-5 gap-2">
                {([2, 3, 4, 5, 6] as const).map((count) => {
                  const active = maxPlayers === count;
                  return (
                    <button
                      key={count}
                      type="button"
                      onClick={() => handlePlayerCountSelect(count)}
                      className={`flex flex-col items-center justify-center rounded-xl border py-2.5 text-sm font-bold transition cursor-pointer ${
                        active
                          ? 'border-amber-400 bg-amber-400/15 text-amber-300 shadow'
                          : 'border-slate-700 bg-slate-950/60 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      <span>{count}P</span>
                      <span className="text-[10px] font-normal text-slate-400">
                        {count >= 5 ? 'Hex' : 'Classic'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mb-6">
              <label className="mb-2 block text-xs font-semibold tracking-wider text-slate-400 uppercase">
                Board Layout
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={maxPlayers >= 5}
                  onClick={() => setBoardType('4p')}
                  className={`flex items-center gap-2.5 rounded-xl border p-3 text-left transition ${
                    maxPlayers >= 5
                      ? 'cursor-not-allowed border-slate-800 bg-slate-950/40 opacity-40'
                      : effectiveBoard === '4p'
                      ? 'cursor-pointer border-amber-400 bg-amber-400/15 text-white'
                      : 'cursor-pointer border-slate-700 bg-slate-950/60 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <Square className="h-5 w-5 shrink-0 text-amber-400" />
                  <div>
                    <div className="text-sm font-bold">Classic 4-Arm</div>
                    <div className="text-xs text-slate-400">2–4 players</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setBoardType('6p')}
                  className={`flex items-center gap-2.5 rounded-xl border p-3 text-left transition cursor-pointer ${
                    effectiveBoard === '6p'
                      ? 'border-amber-400 bg-amber-400/15 text-white'
                      : 'border-slate-700 bg-slate-950/60 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <Hexagon className="h-5 w-5 shrink-0 text-amber-400" />
                  <div>
                    <div className="text-sm font-bold">Hexagonal 6-Arm</div>
                    <div className="text-xs text-slate-400">2–6 players</div>
                  </div>
                </button>
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={!connected || submitting}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-5 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            Create {maxPlayers}-Player Room
          </button>
        </form>

        {/* Join Room */}
        <div className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900/70 p-6 shadow-xl">
          <div className="mb-5 flex items-center gap-2.5">
            <LogIn className="h-5 w-5 text-sky-400" />
            <h2 className="text-lg font-bold text-white">Join Existing Room</h2>
          </div>

          <form onSubmit={handleJoin} className="mb-6 flex gap-2">
            <input
              type="text"
              maxLength={8}
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="Room code (e.g. K9X4M2)"
              className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-4 py-2.5 font-mono text-sm tracking-widest text-white uppercase outline-none focus:border-sky-400"
            />
            <button
              type="submit"
              disabled={!connected || submitting || !joinCode.trim()}
              className="cursor-pointer rounded-xl bg-sky-500 px-5 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Join
            </button>
          </form>

          <div className="flex items-center justify-between border-t border-slate-800 pt-4 mb-3">
            <span className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-slate-400 uppercase">
              <Users className="h-3.5 w-3.5" /> Open Waiting Rooms ({openRooms.length})
            </span>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto max-h-52 pr-1">
            {openRooms.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-800 py-8 text-center text-sm text-slate-500">
                No waiting rooms right now. Create one to get started!
              </div>
            ) : (
              openRooms.map((r) => {
                const filled = r.playerCount + r.botCount;
                return (
                  <div
                    key={r.code}
                    className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-amber-300">
                          {r.code}
                        </span>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300 uppercase">
                          {r.boardType === '6p' ? 'Hex 6P' : 'Classic 4P'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-400">
                        Host: {r.hostName} • {filled}/{r.maxPlayers} seats filled
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={filled >= r.maxPlayers}
                      onClick={() =>
                        onJoinRoom(r.code, playerName.trim() || 'Player')
                      }
                      className="cursor-pointer rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-sky-500 hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {filled >= r.maxPlayers ? 'Full' : 'Join'}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
