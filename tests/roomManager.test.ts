import { describe, expect, it } from 'vitest';
import { RoomManager } from '../server/src/roomManager.js';

describe('RoomManager multiplayer lifecycle', () => {
  it('supports 6-player room creation, joining, bot fill, and turn enforcement', async () => {
    const manager = new RoomManager(
      () => {},
      () => {}
    );

    const created = await manager.createRoom(
      {
        playerName: 'Alice',
        maxPlayers: 6,
        boardType: '4p', // should auto-upgrade to 6p for 6 players
        playerId: 'alice-1',
      },
      'sock-1'
    );
    expect(created.ok).toBe(true);
    const code = created.room!.code;
    expect(created.room!.boardType).toBe('6p');
    expect(created.room!.seats).toHaveLength(6);

    const joined = await manager.joinRoom(
      { code, playerName: 'Bob', playerId: 'bob-2' },
      'sock-2'
    );
    expect(joined.ok).toBe(true);

    // Bob switches to purple seat
    await manager.selectSeat(code, 'bob-2', 'purple');
    const purpleSeat = joined.room!.seats.find((s) => s.color === 'purple');
    expect(purpleSeat?.playerId).toBe('bob-2');

    // Host Alice adds a bot and starts match
    await manager.addBot(code, 'alice-1', 'yellow');
    const started = await manager.startGame(code, 'alice-1');
    expect(started.ok).toBe(true);
    expect(started.room!.game?.players).toHaveLength(3);

    // Out-of-turn roll from Bob is ignored (Alice is turn 0)
    const before = JSON.stringify(started.room!.game);
    await manager.rollDiceAction(code, 'bob-2');
    expect(JSON.stringify(started.room!.game)).toBe(before);

    // Alice rolls
    await manager.rollDiceAction(code, 'alice-1');
    expect(started.room!.game?.diceValue).not.toBeNull();

    await manager.destroyRoom(code);
  });
});
