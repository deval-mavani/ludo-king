import { GameView } from './components/GameView';
import { HomeLobby } from './components/HomeLobby';
import { RoomLobby } from './components/RoomLobby';
import { useLudoSocket } from './hooks/useSocket';

export function App() {
  const {
    playerId,
    connected,
    room,
    openRooms,
    error,
    createRoom,
    joinRoom,
    leaveRoom,
    selectSeat,
    addBot,
    removeBot,
    startGame,
    rollDice,
    moveToken,
    playAgain,
  } = useLudoSocket();

  if (!room) {
    return (
      <HomeLobby
        connected={connected}
        openRooms={openRooms}
        error={error}
        onCreateRoom={createRoom}
        onJoinRoom={joinRoom}
      />
    );
  }

  if (room.status === 'waiting' || !room.game) {
    return (
      <RoomLobby
        room={room}
        localPlayerId={playerId}
        error={error}
        onSelectSeat={selectSeat}
        onAddBot={addBot}
        onRemoveBot={removeBot}
        onStartGame={startGame}
        onLeaveRoom={leaveRoom}
      />
    );
  }

  return (
    <GameView
      room={room}
      localPlayerId={playerId}
      onRollDice={rollDice}
      onMoveToken={moveToken}
      onPlayAgain={playAgain}
      onLeaveRoom={leaveRoom}
    />
  );
}

export default App;
