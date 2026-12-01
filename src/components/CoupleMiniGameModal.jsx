import React, { useState, useEffect, useCallback, useRef } from 'react';
import { X, Trophy, RotateCcw, Coins, Share2, Users, Bot, Handshake } from 'lucide-react';
import confetti from 'canvas-confetti';

const WINNING_COMBINATIONS = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], // Rows
  [0, 3, 6], [1, 4, 7], [2, 5, 8], // Columns
  [0, 4, 8], [2, 4, 6]             // Diagonals
];

export default function CoupleMiniGameModal({
  isOpen,
  onClose,
  socketRef,
  role,
  activeDoraName,
  onSendChatInvite,
  gameState,
  onAction
}) {
  const [playMode, setPlayMode] = useState('online'); // 'online' | 'bot' | 'pass'
  const [localBoard, setLocalBoard] = useState(Array(9).fill(null));
  const [localTurn, setLocalTurn] = useState('H');
  const [localWinner, setLocalWinner] = useState(null);
  const [localIsDraw, setLocalIsDraw] = useState(false);
  const [localScores, setLocalScores] = useState({ H: 0, A: 0 });
  const botRewardSentRef = useRef(false);

  const board = playMode === 'online' ? (gameState?.board || Array(9).fill(null)) : localBoard;
  const turn = playMode === 'online' ? (gameState?.turn || 'H') : localTurn;
  const betAmount = gameState?.betAmount ?? 2.0; // ₹2.00 or ₹5.00
  const winner = playMode === 'online' ? (gameState?.winner || null) : localWinner;
  const isDraw = playMode === 'online' ? Boolean(gameState?.isDraw) : localIsDraw;
  const scores = playMode === 'online' ? (gameState?.scores || { H: 0, A: 0 }) : localScores;
  const gameStatus = winner ? 'WON' : (isDraw ? 'DRAW' : 'PLAYING');

  const isCurrentAdmin = (role === 'parent' || role === 'admin');
  const mySymbol = isCurrentAdmin ? 'H' : 'A';
  const botSymbol = mySymbol === 'H' ? 'A' : 'H';
  const myLabel = isCurrentAdmin ? 'Darsh' : activeDoraName;
  const oppLabel = playMode === 'bot' ? 'XO Bot 🤖' : (playMode === 'pass' ? (turn === 'H' ? 'Darsh' : activeDoraName) : (isCurrentAdmin ? activeDoraName : 'Darsh'));

  // Request live server state whenever modal opens or socket reconnects
  useEffect(() => {
    if (isOpen && playMode === 'online' && socketRef?.current) {
      socketRef.current.emit('couple_game_get_state', { gameId: 'tictactoe' });
    }
  }, [isOpen, playMode, socketRef]);

  // Confetti when winning
  useEffect(() => {
    if (winner === mySymbol || (playMode === 'pass' && winner)) {
      try { confetti({ particleCount: 80, spread: 70 }); } catch (e) {}
    }
  }, [winner, mySymbol, playMode]);

  const checkWinner = useCallback((squares) => {
    for (const combo of WINNING_COMBINATIONS) {
      const [a, b, c] = combo;
      if (squares[a] && squares[a] === squares[b] && squares[a] === squares[c]) {
        return squares[a];
      }
    }
    if (squares.every(s => s !== null)) {
      return 'DRAW';
    }
    return null;
  }, []);

  const findSmartBotMove = useCallback((squares, botSym, humanSym) => {
    const empty = squares.map((v, i) => (v === null ? i : -1)).filter((i) => i !== -1);
    if (empty.length === 0) return -1;

    // 1. Always win if 1 move away
    for (const idx of empty) {
      const copy = [...squares];
      copy[idx] = botSym;
      if (checkWinner(copy) === botSym) return idx;
    }
    // 2. 70% chance to block human win or grab center/corner so Bot stays fun & beatable
    if (Math.random() < 0.7) {
      for (const idx of empty) {
        const copy = [...squares];
        copy[idx] = humanSym;
        if (checkWinner(copy) === humanSym) return idx;
      }
      if (squares[4] === null && Math.random() < 0.65) return 4;
    }
    return empty[Math.floor(Math.random() * empty.length)];
  }, [checkWinner]);

  // Bot turn automation
  useEffect(() => {
    if (!isOpen || playMode !== 'bot' || gameStatus !== 'PLAYING' || turn !== botSymbol) return;
    const timer = setTimeout(() => {
      const moveIdx = findSmartBotMove(localBoard, botSymbol, mySymbol);
      if (moveIdx === -1) return;
      const newBoard = [...localBoard];
      newBoard[moveIdx] = botSymbol;
      const winResult = checkWinner(newBoard);
      const nextTurn = botSymbol === 'H' ? 'A' : 'H';

      setLocalBoard(newBoard);
      if (winResult && winResult !== 'DRAW') {
        setLocalWinner(winResult);
        setLocalScores((prev) => ({ ...prev, [winResult]: (prev[winResult] || 0) + 1 }));
      } else if (winResult === 'DRAW') {
        setLocalIsDraw(true);
      } else {
        setLocalTurn(nextTurn);
      }
    }, 620);
    return () => clearTimeout(timer);
  }, [isOpen, playMode, gameStatus, turn, botSymbol, mySymbol, localBoard, findSmartBotMove, checkWinner]);

  const handleSquareClick = (index) => {
    if (board[index] || gameStatus !== 'PLAYING') return;
    const canPlayOnline = playMode === 'online' && turn === mySymbol;
    const canPlayBot = playMode === 'bot' && turn === mySymbol;
    const canPlayPass = playMode === 'pass';
    if (!canPlayOnline && !canPlayBot && !canPlayPass) return;

    const activeMark = playMode === 'pass' ? turn : mySymbol;
    const newBoard = [...board];
    newBoard[index] = activeMark;

    const winResult = checkWinner(newBoard);
    const nextTurn = activeMark === 'H' ? 'A' : 'H';

    if (playMode !== 'online') {
      setLocalBoard(newBoard);
      if (winResult && winResult !== 'DRAW') {
        setLocalWinner(winResult);
        setLocalScores((prev) => ({ ...prev, [winResult]: (prev[winResult] || 0) + 1 }));
        if (playMode === 'bot' && winResult === mySymbol && !botRewardSentRef.current) {
          botRewardSentRef.current = true;
          const rewardPayload = {
            type: 'BOT_WIN_REWARD',
            gameId: 'tictactoe',
            rewardId: `xo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            winnerRole: role,
            playerName: myLabel
          };
          if (onAction) onAction(rewardPayload);
          else if (socketRef?.current) socketRef.current.emit('couple_game_bot_win', rewardPayload);
        }
      } else if (winResult === 'DRAW') {
        setLocalIsDraw(true);
      } else {
        setLocalTurn(nextTurn);
      }
      return;
    }

    let actionPayload;
    if (winResult && winResult !== 'DRAW') {
      actionPayload = {
        type: 'MATCH_FINISH',
        gameId: 'tictactoe',
        betAmount,
        board: newBoard,
        turn: nextTurn,
        winner: winResult,
        isDraw: false,
        scores: { ...scores, [winResult]: (scores[winResult] || 0) + 1 }
      };
    } else if (winResult === 'DRAW') {
      actionPayload = {
        type: 'MATCH_FINISH',
        gameId: 'tictactoe',
        betAmount,
        board: newBoard,
        turn: nextTurn,
        winner: null,
        isDraw: true,
        scores
      };
    } else {
      actionPayload = {
        type: 'MOVE',
        gameId: 'tictactoe',
        betAmount,
        board: newBoard,
        turn: nextTurn,
        scores
      };
    }

    if (onAction) {
      onAction(actionPayload);
    }
    if (socketRef?.current) {
      socketRef.current.emit('couple_game_action', actionPayload);
      socketRef.current.emit('arcade_game_action', actionPayload);
    }
  };

  const handleSelectBet = (amt) => {
    if (playMode !== 'online' || gameStatus !== 'PLAYING' || board.some(s => s !== null)) return;
    const payload = {
      type: 'BET_CHANGE',
      gameId: 'tictactoe',
      betAmount: amt,
      board,
      turn,
      scores
    };
    if (onAction) {
      onAction(payload);
    }
    if (socketRef?.current) {
      socketRef.current.emit('couple_game_action', payload);
      socketRef.current.emit('arcade_game_action', payload);
    }
  };

  const handleResetGame = () => {
    botRewardSentRef.current = false;
    const freshBoard = Array(9).fill(null);
    if (playMode !== 'online') {
      setLocalBoard(freshBoard);
      setLocalTurn(playMode === 'bot' ? mySymbol : 'H');
      setLocalWinner(null);
      setLocalIsDraw(false);
      return;
    }
    const payload = {
      type: 'RESET',
      gameId: 'tictactoe',
      betAmount,
      board: freshBoard,
      turn: 'H',
      winner: null,
      isDraw: false,
      scores
    };
    if (onAction) {
      onAction(payload);
    }
    if (socketRef?.current) {
      socketRef.current.emit('couple_game_action', payload);
      socketRef.current.emit('arcade_game_action', payload);
    }
  };

  const handleSwitchMode = (mode) => {
    botRewardSentRef.current = false;
    setPlayMode(mode);
    setLocalBoard(Array(9).fill(null));
    setLocalTurn(mode === 'bot' ? mySymbol : 'H');
    setLocalWinner(null);
    setLocalIsDraw(false);
  };

  const handleSendInviteToChat = () => {
    if (onSendChatInvite) {
      onSendChatInvite('tictactoe', betAmount);
    }
    if (socketRef?.current) {
      socketRef.current.emit('couple_game_invite', {
        game: 'tictactoe',
        challenger: myLabel,
        challengerRole: role,
        betAmount
      });
    }
    alert(`💌 Tic-Tac-Toe Challenge sent to ${oppLabel}!\n\nA live invite banner and clickable link have been sent.`);
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black/85 backdrop-blur-md z-[99999] flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200 font-sans"
      onClick={(e) => { if (e.target === e.currentTarget && onClose) onClose(); }}
    >
      <div className="bg-[#141414] border-2 border-purple-500/70 rounded-3xl max-w-sm w-full p-5 text-center shadow-2xl relative space-y-4 animate-in zoom-in-95 duration-200">
        
        {/* HEADER */}
        <div className="flex items-center justify-between border-b border-[#262626] pb-2.5">
          <div className="flex items-center gap-2">
            <span className="text-xl">⚔️</span>
            <div className="text-left">
              <h3 className="text-sm font-black text-white flex items-center gap-1.5">
                <span>Couple Tic-Tac-Toe</span>
                <span className="text-[10px] bg-purple-500/20 text-purple-300 border border-purple-500/40 px-1.5 py-0.2 rounded font-mono">LIVE BETTING</span>
              </h3>
              <p className="text-[10px] text-gray-400 font-mono">Win opponent's bet into Love Balance!</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleSendInviteToChat}
              className="bg-purple-600 hover:bg-purple-500 text-white text-[11px] font-bold px-2 py-1 rounded-xl cursor-pointer shadow flex items-center gap-1 active:scale-95 transition-all"
              title={`Send Tic-Tac-Toe Invite to ${oppLabel}`}
            >
              <Share2 size={12} />
              <span>Invite</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-gray-400 hover:text-white p-1 rounded-xl cursor-pointer hover:bg-[#222]"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* MODE SELECTOR BAR */}
        <div className="flex items-center justify-center bg-[#18181a] p-1 rounded-xl border border-[#292929] text-[11px] gap-1">
          {[
            { id: 'online', label: 'Online 2P', Icon: Users },
            { id: 'bot', label: 'Vs Bot', Icon: Bot },
            { id: 'pass', label: 'Pass & Play', Icon: Handshake }
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => handleSwitchMode(id)}
              className={`flex-1 py-1.5 px-2 rounded-lg font-bold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                playMode === id
                  ? 'bg-gradient-to-r from-purple-500 to-indigo-500 text-white shadow'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <Icon size={12} />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* BET AMOUNT SELECTOR & SCOREBOARD */}
        <div className="flex items-center justify-between bg-[#1b1b1b] p-2.5 rounded-2xl border border-[#2d2d2d] text-xs">
          {playMode === 'bot' ? (
            <div className="flex items-center gap-1 font-bold text-[11px] text-emerald-300 bg-emerald-950/50 border border-emerald-500/40 px-2 py-1 rounded-xl">
              <span>🤖 Win: +1 💖</span>
              <span className="text-[10px] text-gray-300 font-normal">(Lose ₹0)</span>
            </div>
          ) : playMode === 'pass' ? (
            <div className="text-[11px] font-bold text-gray-300 px-1">
              🤝 Friendly Local Match
            </div>
          ) : (
            <div className="flex items-center gap-1.5 font-bold">
              <Coins size={14} className="text-amber-400" />
              <span className="text-gray-300">Bet:</span>
              <button
                type="button"
                disabled={gameStatus !== 'PLAYING' || board.some(s => s !== null)}
                onClick={() => handleSelectBet(2.0)}
                className={`px-2 py-0.5 rounded-lg border font-mono transition-all ${
                  betAmount === 2.0
                    ? 'bg-amber-500 text-black border-amber-400 font-black shadow'
                    : 'bg-[#121212] text-gray-400 border-[#333]'
                }`}
              >
                ₹2
              </button>
              <button
                type="button"
                disabled={gameStatus !== 'PLAYING' || board.some(s => s !== null)}
                onClick={() => handleSelectBet(5.0)}
                className={`px-2 py-0.5 rounded-lg border font-mono transition-all ${
                  betAmount === 5.0
                    ? 'bg-amber-500 text-black border-amber-400 font-black shadow'
                    : 'bg-[#121212] text-gray-400 border-[#333]'
                }`}
              >
                ₹5
              </button>
            </div>
          )}

          {/* SCORES */}
          <div className="flex items-center gap-2 font-mono font-bold text-xs">
            <span className="text-blue-400">{playMode === 'bot' && mySymbol !== 'H' ? 'Bot' : 'Darsh'}: {scores.H}</span>
            <span className="text-gray-500">|</span>
            <span className="text-pink-400">{playMode === 'bot' && mySymbol !== 'A' ? 'Bot' : activeDoraName}: {scores.A}</span>
          </div>
        </div>

        {/* TURN INDICATOR BANNER */}
        <div className={`p-2 rounded-xl text-xs font-bold transition-all ${
          gameStatus === 'WON'
            ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-500/60 animate-bounce'
            : (gameStatus === 'DRAW'
                ? 'bg-zinc-800 text-gray-300 border border-zinc-700'
                : (playMode === 'pass' || turn === mySymbol
                    ? 'bg-purple-950/70 text-purple-200 border border-purple-500/50 animate-pulse'
                    : 'bg-[#1c1c1c] text-gray-400 border border-[#2c2c2c]'))
        }`}>
          {gameStatus === 'WON'
            ? (playMode === 'bot'
                ? (winner === mySymbol
                    ? '🏆 You Beat the Bot! (+1 💖 Love Balance Earned!)'
                    : '🤖 Bot Won! Zero Balance Deducted — Try Again!')
                : playMode === 'pass'
                ? `🏆 ${winner === 'H' ? 'Darsh' : activeDoraName} Won!`
                : `🏆 ${winner === mySymbol ? 'You Won!' : `${oppLabel} Won!`} (+₹${Number(betAmount || 0).toFixed(2)} Pot Awarded)`)
            : (gameStatus === 'DRAW'
                ? '🤝 Match Tied! Zero Loss.'
                : (playMode === 'pass'
                    ? `✨ ${turn === 'H' ? 'Darsh (✕)' : `${activeDoraName} (◯)`}'s Turn!`
                    : (turn === mySymbol ? '✨ Your Turn! Tap an empty tile.' : `⏳ ${oppLabel} is thinking...`)))}
        </div>

        {/* 3x3 TIC-TAC-TOE BOARD */}
        <div className="grid grid-cols-3 gap-2.5 bg-[#0e0e0e] p-3 rounded-2xl border border-[#2a2a2a] shadow-inner">
          {board.map((cell, idx) => {
            const isClickable = !cell && gameStatus === 'PLAYING' && (playMode === 'pass' || turn === mySymbol);
            return (
              <button
                key={idx}
                type="button"
                disabled={!isClickable}
                onClick={() => handleSquareClick(idx)}
                className={`h-20 rounded-xl flex items-center justify-center text-3xl font-black transition-all shadow select-none ${
                  cell === 'H'
                    ? 'bg-blue-950/80 text-blue-400 border-2 border-blue-500/80'
                    : (cell === 'A'
                        ? 'bg-pink-950/80 text-pink-400 border-2 border-pink-500/80'
                        : (isClickable
                            ? 'bg-[#1c1c1c] hover:bg-[#282828] border border-[#333] hover:border-purple-400 cursor-pointer active:scale-95'
                            : 'bg-[#141414] border border-[#222] cursor-not-allowed opacity-50'))
                }`}
              >
                {cell === 'H' ? '✕' : (cell === 'A' ? '◯' : '')}
              </button>
            );
          })}
        </div>

        {/* CONTROLS */}
        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={handleResetGame}
            className="flex-1 bg-gradient-to-r from-purple-700 to-indigo-600 hover:from-purple-600 hover:to-indigo-500 text-white font-bold py-2.5 rounded-xl cursor-pointer shadow active:scale-95 transition-all text-xs flex items-center justify-center gap-1.5"
          >
            <RotateCcw size={14} />
            <span>Rematch / New Game</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="bg-[#222] hover:bg-[#2c2c2c] text-gray-300 font-bold px-4 py-2.5 rounded-xl cursor-pointer border border-[#333] text-xs transition-all active:scale-95"
          >
            Close
          </button>
        </div>

      </div>
    </div>
  );
}
