import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Volume2, VolumeX, RotateCcw, Send, X, Users, Bot, Handshake, Sparkles, ShieldAlert } from 'lucide-react';
import confetti from 'canvas-confetti';

const UNO_COLORS = ['RED', 'BLUE', 'GREEN', 'YELLOW'];
const UNO_NUMBERS = ['ZERO', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE'];
const UNO_ACTIONS = ['PLUS_TWO', 'BLOCK', 'REVERSE'];

const COLOR_STYLES = {
  RED: {
    ring: 'ring-red-500 shadow-[0_0_45px_rgba(239,68,68,0.55)]',
    bg: 'bg-red-600',
    pill: 'bg-red-500/20 border-red-400/50 text-red-200',
    glow: 'from-red-600/35 via-rose-900/20 to-black/40',
    label: 'Red',
    hex: '#ef4444'
  },
  BLUE: {
    ring: 'ring-blue-500 shadow-[0_0_45px_rgba(59,130,246,0.55)]',
    bg: 'bg-blue-600',
    pill: 'bg-blue-500/20 border-blue-400/50 text-blue-200',
    glow: 'from-blue-600/35 via-indigo-900/20 to-black/40',
    label: 'Blue',
    hex: '#3b82f6'
  },
  GREEN: {
    ring: 'ring-emerald-500 shadow-[0_0_45px_rgba(16,185,129,0.55)]',
    bg: 'bg-emerald-600',
    pill: 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200',
    glow: 'from-emerald-600/35 via-teal-900/20 to-black/40',
    label: 'Green',
    hex: '#10b981'
  },
  YELLOW: {
    ring: 'ring-amber-400 shadow-[0_0_45px_rgba(251,191,36,0.55)]',
    bg: 'bg-amber-400',
    pill: 'bg-amber-500/20 border-amber-400/50 text-amber-200',
    glow: 'from-amber-500/35 via-yellow-900/20 to-black/40',
    label: 'Yellow',
    hex: '#f59e0b'
  }
};

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function createUnoDeck() {
  const deck = [];
  let seq = 1;
  UNO_COLORS.forEach((color) => {
    deck.push({ id: `c_${seq++}_${color}_ZERO`, color, type: 'ZERO' });
    UNO_NUMBERS.slice(1).forEach((num) => {
      deck.push({ id: `c_${seq++}_${color}_${num}_1`, color, type: num });
      deck.push({ id: `c_${seq++}_${color}_${num}_2`, color, type: num });
    });
    UNO_ACTIONS.forEach((act) => {
      deck.push({ id: `c_${seq++}_${color}_${act}_1`, color, type: act });
      deck.push({ id: `c_${seq++}_${color}_${act}_2`, color, type: act });
    });
  });
  for (let i = 0; i < 4; i++) {
    deck.push({ id: `c_${seq++}_ANY_COLOR_CHANGE_${i}`, color: 'ANY', type: 'COLOR_CHANGE' });
    deck.push({ id: `c_${seq++}_ANY_PLUS_FOUR_${i}`, color: 'ANY', type: 'PLUS_FOUR' });
  }
  return shuffleArray(deck);
}

function buildInitialUnoDeal(existingScores = { H: 0, A: 0 }, betAmount = 2.0) {
  let deck = createUnoDeck();
  const handH = deck.splice(0, 7);
  const handA = deck.splice(0, 7);

  // Start with a clean colored number card on the center discard pile
  let startIdx = deck.findIndex((c) => c.color !== 'ANY' && UNO_NUMBERS.includes(c.type));
  if (startIdx < 0) startIdx = 0;
  const [firstCard] = deck.splice(startIdx, 1);

  return {
    hands: { H: handH, A: handA },
    drawPile: deck,
    discardPile: [firstCard],
    currentCard: firstCard,
    activeColor: firstCard.color === 'ANY' ? 'RED' : firstCard.color,
    stack: 0,
    choosingColor: null,
    unoCalled: { H: false, A: false },
    pendingDrawnCard: null,
    turn: 'H',
    statusMsg: 'UNO Royale ready! Darsh goes first.',
    scores: existingScores,
    betAmount,
    winner: null,
    lastEvent: { type: 'RESET', ts: Date.now() }
  };
}

function canPlayUnoCard(card, currentCard, activeColor, stack) {
  if (!card || !currentCard) return false;
  if (stack > 0) {
    if (currentCard.type === 'PLUS_TWO') {
      return card.type === 'PLUS_TWO' || card.type === 'PLUS_FOUR';
    }
    if (currentCard.type === 'PLUS_FOUR') {
      return card.type === 'PLUS_FOUR';
    }
    return false;
  }
  if (card.type === 'PLUS_FOUR' || card.type === 'COLOR_CHANGE') {
    return true;
  }
  return card.color === activeColor || card.type === currentCard.type;
}

function getCardAssetSrc(card, activeColor, isCenter = false) {
  if (!card) return '/uno/cards/UNO_CARD.png';
  if (card.type === 'COLOR_CHANGE' || card.type === 'PLUS_FOUR') {
    if (isCenter && activeColor && UNO_COLORS.includes(activeColor)) {
      return `/uno/gifs/${activeColor}_${card.type}.gif`;
    }
    if (card.chosenColor && UNO_COLORS.includes(card.chosenColor)) {
      return `/uno/cards/${card.chosenColor}_${card.type}.png`;
    }
    return `/uno/cards/ANY_${card.type}.png`;
  }
  return `/uno/cards/${card.color}_${card.type}.png`;
}

function drawFromPiles(drawPile, discardPile, count) {
  let pool = [...(drawPile || [])];
  let discard = [...(discardPile || [])];
  const drawn = [];

  for (let i = 0; i < count; i++) {
    if (pool.length === 0) {
      if (discard.length > 1) {
        const top = discard[discard.length - 1];
        const recycled = discard.slice(0, -1).map((c) => ({ ...c, chosenColor: undefined }));
        pool = shuffleArray(recycled);
        discard = [top];
      } else {
        // Emergency fresh deck refill so a game never deadlocks
        pool = createUnoDeck();
      }
    }
    if (pool.length > 0) {
      drawn.push(pool.shift());
    }
  }
  return { drawn, nextDrawPile: pool, nextDiscardPile: discard };
}

export default function UnoGameModal({
  isOpen,
  onClose,
  socketRef,
  role,
  activeDoraName,
  onSendChatInvite,
  gameState,
  onAction
}) {
  const isCurrentAdmin = role === 'parent' || role === 'admin';
  const myId = isCurrentAdmin ? 'H' : 'A';
  const oppId = myId === 'H' ? 'A' : 'H';

  const [playMode, setPlayMode] = useState('online'); // 'online' | 'bot' | 'pass'
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [centerFx, setCenterFx] = useState(null); // { img, text, color, id }
  const [cardDropAnim, setCardDropAnim] = useState(false);

  const [localGame, setLocalGame] = useState(() => buildInitialUnoDeal({ H: 0, A: 0 }, 2.0));
  const [onlineState, setOnlineState] = useState(() => buildInitialUnoDeal({ H: 0, A: 0 }, 2.0));

  const lastHandledEventTsRef = useRef(0);
  const audioBankRef = useRef({});
  const botTimerRef = useRef(null);
  const botRewardSentRef = useRef(false);

  // Preload all 10 authentic UNO MP3 sounds once
  useEffect(() => {
    if (typeof Audio === 'undefined') return;
    const names = [
      'block',
      'card_pickup',
      'card_place',
      'change_color',
      'choose_color',
      'color_change',
      'color_press',
      'plus_four',
      'plus_two',
      'reverse'
    ];
    names.forEach((name) => {
      try {
        const audio = new Audio(`/uno/sounds/${name}.mp3`);
        audio.preload = 'auto';
        audio.volume = 0.72;
        audioBankRef.current[name] = audio;
      } catch (e) {}
    });
  }, []);

  const playUnoSound = useCallback((name) => {
    if (!soundEnabled) return;
    try {
      const base = audioBankRef.current[name];
      if (base) {
        const clone = base.cloneNode();
        clone.volume = 0.75;
        clone.play().catch(() => {});
      } else if (typeof Audio !== 'undefined') {
        const a = new Audio(`/uno/sounds/${name}.mp3`);
        a.volume = 0.75;
        a.play().catch(() => {});
      }
    } catch (e) {}
  }, [soundEnabled]);

  const triggerCenterFx = useCallback((fx) => {
    if (!fx) return;
    setCenterFx({ ...fx, id: Date.now() + Math.random() });
    setTimeout(() => {
      setCenterFx((prev) => (prev && prev.ts === fx.ts ? null : prev));
    }, 1150);
  }, []);

  const handleEventEffects = useCallback((ev, winnerVal) => {
    if (!ev || !ev.ts || ev.ts === lastHandledEventTsRef.current) return;
    lastHandledEventTsRef.current = ev.ts;

    if (ev.type === 'CARD_PLACE' || ev.type === 'COLOR_CHOSEN') {
      setCardDropAnim(true);
      setTimeout(() => setCardDropAnim(false), 380);
    }

    switch (ev.sound) {
      case 'block':
        playUnoSound('block');
        triggerCenterFx({ ts: ev.ts, img: '/uno/overlays/BLOCK.png', badge: 'SKIPPED! 🚫' });
        break;
      case 'reverse':
        playUnoSound('reverse');
        triggerCenterFx({ ts: ev.ts, img: '/uno/ui/direction.png', badge: 'REVERSE! PLAY AGAIN 🔄' });
        break;
      case 'plus_two':
        playUnoSound('plus_two');
        triggerCenterFx({ ts: ev.ts, img: '/uno/overlays/PLUS_CARD.png', badge: ev.label || '+2 STACK! ⚡' });
        break;
      case 'plus_four':
        playUnoSound('plus_four');
        triggerCenterFx({ ts: ev.ts, img: '/uno/overlays/PLUS_CARD.png', badge: ev.label || '+4 WILD! 🔥' });
        break;
      case 'choose_color':
        playUnoSound('choose_color');
        break;
      case 'change_color':
        playUnoSound('change_color');
        triggerCenterFx({ ts: ev.ts, badge: `COLOR -> ${ev.color || ''} 🎨`, color: ev.color });
        break;
      case 'card_pickup':
        playUnoSound('card_pickup');
        if (ev.label) triggerCenterFx({ ts: ev.ts, badge: ev.label });
        break;
      case 'uno_call':
        playUnoSound('color_press');
        triggerCenterFx({ ts: ev.ts, img: '/uno/ui/call_uno.png', badge: 'UNO CALLED! 🔥' });
        break;
      case 'uno_catch':
        playUnoSound('plus_two');
        triggerCenterFx({ ts: ev.ts, img: '/uno/ui/catch_uno.png', badge: 'CAUGHT! +2 PENALTY! 🚨' });
        break;
      case 'card_place':
        playUnoSound('card_place');
        break;
      default:
        break;
    }

    if (winnerVal) {
      playUnoSound('color_change');
      try {
        confetti({ particleCount: 95, spread: 80, origin: { y: 0.55 } });
      } catch (e) {}
    }
  }, [playUnoSound, triggerCenterFx]);

  // Sync incoming authoritative online gameState from App.js / Socket.io
  useEffect(() => {
    if (!gameState) return;
    if (Array.isArray(gameState?.hands?.H) && gameState?.currentCard) {
      setOnlineState({
        hands: { H: [...(gameState.hands.H || [])], A: [...(gameState.hands.A || [])] },
        drawPile: [...(gameState.drawPile || [])],
        discardPile: [...(gameState.discardPile || [])],
        currentCard: gameState.currentCard,
        activeColor: gameState.activeColor || 'RED',
        stack: gameState.stack || 0,
        choosingColor: gameState.choosingColor || null,
        unoCalled: gameState.unoCalled || { H: false, A: false },
        pendingDrawnCard: gameState.pendingDrawnCard || null,
        turn: gameState.turn || 'H',
        statusMsg: gameState.statusMsg || 'Match live!',
        scores: gameState.scores || { H: 0, A: 0 },
        betAmount: gameState.betAmount !== undefined ? gameState.betAmount : 2.0,
        winner: gameState.winner || null,
        lastEvent: gameState.lastEvent || null
      });
      if (gameState.lastEvent) {
        handleEventEffects(gameState.lastEvent, gameState.winner);
      }
    }
  }, [gameState, handleEventEffects]);

  // Request latest state when opening modal in online mode
  useEffect(() => {
    if (!isOpen || !socketRef?.current) return;
    socketRef.current.emit('couple_game_get_state', { gameId: 'uno' });
  }, [isOpen, socketRef]);

  // Auto-deal cards if online state on server is initially empty
  useEffect(() => {
    if (!isOpen || playMode !== 'online') return;
    if (gameState && (!gameState.currentCard || !gameState.hands || (gameState.hands.H?.length === 0 && gameState.hands.A?.length === 0 && !gameState.winner))) {
      const fresh = buildInitialUnoDeal(gameState?.scores || { H: 0, A: 0 }, gameState?.betAmount !== undefined ? gameState.betAmount : 2.0);
      setOnlineState(fresh);
      const payload = { gameId: 'uno', type: 'RESET', ...fresh };
      if (onAction) onAction(payload);
      else if (socketRef?.current) socketRef.current.emit('couple_game_action', payload);
    }
  }, [isOpen, playMode, gameState, onAction, socketRef]);

  const activeState = playMode === 'online' ? onlineState : localGame;
  const activePerspective = useMemo(() => {
    if (playMode === 'pass') return activeState.turn;
    if (playMode === 'bot') return myId;
    return myId;
  }, [playMode, activeState.turn, myId]);

  const oppPerspective = activePerspective === 'H' ? 'A' : 'H';

  const getPlayerLabel = useCallback((pid) => {
    if (playMode === 'bot') {
      return pid === myId ? (isCurrentAdmin ? 'Darsh' : (activeDoraName || 'Dora')) : 'UNO Bot 🤖';
    }
    if (pid === 'H') return 'Darsh';
    return activeDoraName || 'Dora';
  }, [playMode, myId, isCurrentAdmin, activeDoraName]);

  const commitState = useCallback((nextState, actionType = 'MOVE') => {
    if (playMode === 'online') {
      setOnlineState(nextState);
      if (nextState.lastEvent) {
        handleEventEffects(nextState.lastEvent, nextState.winner);
      }
      const payload = {
        gameId: 'uno',
        type: actionType,
        ...nextState
      };
      if (onAction) onAction(payload);
      else if (socketRef?.current) socketRef.current.emit('couple_game_action', payload);
    } else {
      setLocalGame(nextState);
      if (nextState.lastEvent) {
        handleEventEffects(nextState.lastEvent, nextState.winner);
      }
      if (playMode === 'bot' && actionType === 'MATCH_FINISH' && nextState.winner === myId && !botRewardSentRef.current) {
        botRewardSentRef.current = true;
        const rewardPayload = {
          type: 'BOT_WIN_REWARD',
          gameId: 'uno',
          rewardId: `uno_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          winnerRole: role,
          playerName: getPlayerLabel(myId)
        };
        if (onAction) onAction(rewardPayload);
        else if (socketRef?.current) socketRef.current.emit('couple_game_bot_win', rewardPayload);
      }
    }
  }, [playMode, myId, role, onAction, socketRef, handleEventEffects, getPlayerLabel]);

  // Play card handler
  const executePlayCard = useCallback((playerId, card) => {
    const state = activeState;
    if (state.winner || state.turn !== playerId || state.choosingColor) return;
    if (!canPlayUnoCard(card, state.currentCard, state.activeColor, state.stack)) return;

    const otherId = playerId === 'H' ? 'A' : 'H';
    const currentHand = [...(state.hands[playerId] || [])];
    const remainingHand = currentHand.filter((c) => c.id !== card.id);
    const nextHands = { ...state.hands, [playerId]: remainingHand };
    const nextDiscard = [...(state.discardPile || []), card];
    const nextUnoCalled = {
      ...state.unoCalled,
      [playerId]: remainingHand.length === 1 ? state.unoCalled[playerId] : false
    };

    const pName = getPlayerLabel(playerId);
    const oName = getPlayerLabel(otherId);
    const nowTs = Date.now();

    // Check immediate victory
    if (remainingHand.length === 0) {
      const nextScores = {
        ...state.scores,
        [playerId]: (state.scores?.[playerId] || 0) + 1
      };
      const winState = {
        ...state,
        hands: nextHands,
        discardPile: nextDiscard,
        currentCard: card,
        activeColor: card.color === 'ANY' ? state.activeColor : card.color,
        stack: 0,
        choosingColor: null,
        pendingDrawnCard: null,
        unoCalled: nextUnoCalled,
        scores: nextScores,
        winner: playerId,
        statusMsg: `🏆 ${pName} wins UNO Royale!`,
        lastEvent: { type: 'CARD_PLACE', sound: 'card_place', ts: nowTs }
      };
      commitState(winState, 'MATCH_FINISH');
      return;
    }

    // Wild cards need color choice
    if (card.type === 'COLOR_CHANGE' || card.type === 'PLUS_FOUR') {
      const nextState = {
        ...state,
        hands: nextHands,
        discardPile: nextDiscard,
        currentCard: card,
        pendingDrawnCard: null,
        unoCalled: nextUnoCalled,
        choosingColor: playerId,
        statusMsg: `${pName} is picking a Wild color...`,
        lastEvent: { type: 'CARD_PLACE', sound: 'choose_color', ts: nowTs }
      };
      commitState(nextState, 'MOVE');
      return;
    }

    let nextTurn = otherId;
    let nextStack = state.stack || 0;
    let sound = 'card_place';
    let label = null;
    let msg = `${pName} played ${card.color} ${card.type.replace('_', ' ')}. ${oName}'s turn!`;

    if (card.type === 'BLOCK') {
      nextTurn = playerId; // 2-player Skip: opponent loses turn
      sound = 'block';
      msg = `🚫 ${pName} played SKIP! ${pName} plays again!`;
    } else if (card.type === 'REVERSE') {
      nextTurn = playerId; // 2-player Reverse acts like Skip
      sound = 'reverse';
      msg = `🔄 ${pName} played REVERSE! ${pName} plays again!`;
    } else if (card.type === 'PLUS_TWO') {
      nextStack += 2;
      sound = 'plus_two';
      label = `+${nextStack} STACK! ⚡`;
      msg = `⚡ ${pName} played +2! Stack is now +${nextStack} for ${oName}!`;
    }

    commitState({
      ...state,
      hands: nextHands,
      discardPile: nextDiscard,
      currentCard: card,
      activeColor: card.color,
      stack: nextStack,
      choosingColor: null,
      pendingDrawnCard: null,
      unoCalled: nextUnoCalled,
      turn: nextTurn,
      statusMsg: msg,
      lastEvent: { type: 'CARD_PLACE', sound, label, ts: nowTs }
    }, 'MOVE');
  }, [activeState, getPlayerLabel, commitState]);

  // Wild color chosen handler
  const executeChooseColor = useCallback((playerId, color) => {
    const state = activeState;
    if (state.winner || state.choosingColor !== playerId) return;
    const otherId = playerId === 'H' ? 'A' : 'H';
    const isPlusFour = state.currentCard?.type === 'PLUS_FOUR';
    const nextStack = isPlusFour ? (state.stack || 0) + 4 : (state.stack || 0);
    const updatedCard = { ...state.currentCard, chosenColor: color };
    const pName = getPlayerLabel(playerId);
    const oName = getPlayerLabel(otherId);
    const nowTs = Date.now();

    commitState({
      ...state,
      currentCard: updatedCard,
      activeColor: color,
      stack: nextStack,
      choosingColor: null,
      turn: otherId,
      statusMsg: isPlusFour
        ? `🔥 ${pName} dropped WILD +4 -> ${color}! Stack is +${nextStack} for ${oName}!`
        : `🎨 ${pName} switched color to ${color}! ${oName}'s turn!`,
      lastEvent: {
        type: 'COLOR_CHOSEN',
        sound: isPlusFour ? 'plus_four' : 'change_color',
        color,
        label: isPlusFour ? `+${nextStack} WILD! 🔥` : undefined,
        ts: nowTs
      }
    }, 'MOVE');
  }, [activeState, getPlayerLabel, commitState]);

  // Draw card / Accept stack penalty handler
  const executeDraw = useCallback((playerId) => {
    const state = activeState;
    if (state.winner || state.turn !== playerId || state.choosingColor || state.pendingDrawnCard) return;

    const otherId = playerId === 'H' ? 'A' : 'H';
    const count = state.stack > 0 ? state.stack : 1;
    const { drawn, nextDrawPile, nextDiscardPile } = drawFromPiles(state.drawPile, state.discardPile, count);
    const nextHands = {
      ...state.hands,
      [playerId]: [...(state.hands[playerId] || []), ...drawn]
    };
    const nextUnoCalled = { ...state.unoCalled, [playerId]: false };
    const pName = getPlayerLabel(playerId);
    const oName = getPlayerLabel(otherId);
    const nowTs = Date.now();

    if (state.stack > 0) {
      commitState({
        ...state,
        hands: nextHands,
        drawPile: nextDrawPile,
        discardPile: nextDiscardPile,
        stack: 0,
        unoCalled: nextUnoCalled,
        turn: otherId,
        statusMsg: `💥 ${pName} drew +${drawn.length} penalty cards! ${oName}'s turn.`,
        lastEvent: { type: 'DRAW', sound: 'card_pickup', label: `+${drawn.length} CARDS!`, ts: nowTs }
      }, 'MOVE');
      return;
    }

    const drawnCard = drawn[0];
    const canImmediatelyPlay = drawnCard && canPlayUnoCard(drawnCard, state.currentCard, state.activeColor, 0);

    // If human drew a playable card, let them choose Play Now or Keep; Bot/auto checks later
    if (canImmediatelyPlay && !(playMode === 'bot' && playerId === 'A')) {
      commitState({
        ...state,
        hands: nextHands,
        drawPile: nextDrawPile,
        discardPile: nextDiscardPile,
        unoCalled: nextUnoCalled,
        pendingDrawnCard: drawnCard.id,
        statusMsg: `${pName} drew a playable card! Play it or Keep it.`,
        lastEvent: { type: 'DRAW', sound: 'card_pickup', ts: nowTs }
      }, 'MOVE');
      return;
    }

    commitState({
      ...state,
      hands: nextHands,
      drawPile: nextDrawPile,
      discardPile: nextDiscardPile,
      unoCalled: nextUnoCalled,
      pendingDrawnCard: null,
      turn: otherId,
      statusMsg: `${pName} drew 1 card. ${oName}'s turn.`,
      lastEvent: { type: 'DRAW', sound: 'card_pickup', ts: nowTs }
    }, 'MOVE');
  }, [activeState, playMode, getPlayerLabel, commitState]);

  const executeKeepDrawnCard = useCallback((playerId) => {
    const state = activeState;
    if (!state.pendingDrawnCard || state.turn !== playerId) return;
    const otherId = playerId === 'H' ? 'A' : 'H';
    commitState({
      ...state,
      pendingDrawnCard: null,
      turn: otherId,
      statusMsg: `${getPlayerLabel(playerId)} kept the drawn card. ${getPlayerLabel(otherId)}'s turn.`
    }, 'MOVE');
  }, [activeState, getPlayerLabel, commitState]);

  // Press Call UNO or Catch Opponent!
  const handlePressUnoButton = useCallback((callerId, isCatch = false) => {
    const state = activeState;
    if (state.winner) return;
    const targetId = isCatch ? (callerId === 'H' ? 'A' : 'H') : callerId;
    const targetHand = state.hands[targetId] || [];
    const nowTs = Date.now();

    if (!isCatch) {
      // Safe call when down to <= 2 cards (before or right after playing down to 1)
      if (targetHand.length > 2 || state.unoCalled[callerId]) return;
      commitState({
        ...state,
        unoCalled: { ...state.unoCalled, [callerId]: true },
        statusMsg: `🔥 ${getPlayerLabel(callerId)} shouted UNO!`,
        lastEvent: { type: 'UNO_CALL', sound: 'uno_call', ts: nowTs }
      }, 'MOVE');
      return;
    }

    // Catch opponent who has 1 card without UNO called!
    if (targetHand.length === 1 && !state.unoCalled[targetId]) {
      const { drawn, nextDrawPile, nextDiscardPile } = drawFromPiles(state.drawPile, state.discardPile, 2);
      commitState({
        ...state,
        hands: {
          ...state.hands,
          [targetId]: [...targetHand, ...drawn]
        },
        drawPile: nextDrawPile,
        discardPile: nextDiscardPile,
        unoCalled: { ...state.unoCalled, [targetId]: false },
        statusMsg: `🚨 ${getPlayerLabel(callerId)} CAUGHT ${getPlayerLabel(targetId)}! +2 penalty cards!`,
        lastEvent: { type: 'UNO_CATCH', sound: 'uno_catch', ts: nowTs }
      }, 'MOVE');
    }
  }, [activeState, getPlayerLabel, commitState]);

  // Bot AI Turn Automation
  useEffect(() => {
    if (!isOpen || playMode !== 'bot') return;
    if (activeState.winner) return;

    const botId = oppId;
    if (activeState.choosingColor === botId) {
      botTimerRef.current = setTimeout(() => {
        const botHand = activeState.hands[botId] || [];
        const counts = { RED: 0, BLUE: 0, GREEN: 0, YELLOW: 0 };
        botHand.forEach((c) => {
          if (counts[c.color] !== undefined) counts[c.color] += 1;
        });
        const bestColor = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'RED';
        executeChooseColor(botId, bestColor);
      }, 850);
      return () => clearTimeout(botTimerRef.current);
    }

    if (activeState.turn === botId) {
      botTimerRef.current = setTimeout(() => {
        const botHand = activeState.hands[botId] || [];
        if (botHand.length === 2 && !activeState.unoCalled?.[botId] && Math.random() > 0.25) {
          handlePressUnoButton(botId, false);
          return;
        }
        const playable = botHand.filter((c) =>
          canPlayUnoCard(c, activeState.currentCard, activeState.activeColor, activeState.stack)
        );
        if (playable.length > 0) {
          // Prefer action/matching color cards before spending wilds
          const nonWild = playable.find((c) => c.color !== 'ANY') || playable[0];
          executePlayCard(botId, nonWild);
        } else {
          executeDraw(botId);
        }
      }, 950);
      return () => clearTimeout(botTimerRef.current);
    }
  }, [
    isOpen,
    playMode,
    oppId,
    activeState,
    executePlayCard,
    executeDraw,
    executeChooseColor,
    handlePressUnoButton
  ]);

  const handleResetMatch = (newBet = activeState.betAmount, modeOverride = playMode) => {
    botRewardSentRef.current = false;
    const fresh = buildInitialUnoDeal(activeState.scores || { H: 0, A: 0 }, newBet);
    if (modeOverride === 'bot') {
      fresh.turn = myId;
      fresh.statusMsg = `Bot match ready! ${isCurrentAdmin ? 'Darsh' : (activeDoraName || 'Dora')} plays first.`;
    }
    commitState(fresh, 'RESET');
  };

  const handleChangeBet = (betVal) => {
    if (playMode !== 'online') {
      handleResetMatch(betVal);
      return;
    }
    const fresh = buildInitialUnoDeal(activeState.scores || { H: 0, A: 0 }, betVal);
    commitState(fresh, 'RESET');
  };

  if (!isOpen) return null;

  const myHand = activeState.hands?.[activePerspective] || [];
  const oppHand = activeState.hands?.[oppPerspective] || [];
  const isMyTurn = !activeState.winner && activeState.turn === activePerspective;
  const colorStyle = COLOR_STYLES[activeState.activeColor] || COLOR_STYLES.RED;

  const showCallUnoBtn =
    !activeState.winner &&
    myHand.length <= 2 &&
    myHand.length >= 1 &&
    !activeState.unoCalled?.[activePerspective];

  const showCatchOppBtn =
    !activeState.winner &&
    oppHand.length === 1 &&
    !activeState.unoCalled?.[oppPerspective];

  const pendingCardObj = activeState.pendingDrawnCard
    ? myHand.find((c) => c.id === activeState.pendingDrawnCard)
    : null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[10000] bg-black/85 backdrop-blur-md flex items-center justify-center p-1.5 sm:p-4 select-none overflow-y-auto"
    >
      <div
        className={`relative w-full max-w-2xl rounded-3xl border border-white/15 bg-gradient-to-b ${colorStyle.glow} bg-[#130a0d] text-white shadow-[0_25px_70px_rgba(0,0,0,0.9)] overflow-hidden flex flex-col max-h-[96vh]`}
      >
        {/* TOP HEADER */}
        <div className="flex items-center justify-between px-3 sm:px-5 py-2.5 bg-black/50 border-b border-white/10 shrink-0 gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img src="/uno/ui/logo.png" alt="UNO" className="h-7 sm:h-8 w-auto drop-shadow-md shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm sm:text-base font-black tracking-tight text-amber-300 truncate">
                  UNO ROYALE
                </h2>
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/10 text-gray-200 font-bold">
                  2P
                </span>
              </div>
              <p className="text-[10px] sm:text-[11px] text-gray-400 truncate">
                {playMode === 'online' ? 'Live Synced Match' : playMode === 'bot' ? 'Solo vs UNO Bot' : 'Pass & Play'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {playMode === 'online' && onSendChatInvite && (
              <button
                type="button"
                onClick={() => onSendChatInvite('uno', activeState.betAmount)}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-rose-500 hover:brightness-110 text-black font-black text-[11px] cursor-pointer shadow active:scale-95 transition-all"
                title="Send Challenge Invite in Chat"
              >
                <Send size={12} />
                <span className="hidden sm:inline">Invite</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setSoundEnabled((s) => !s)}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-gray-200 cursor-pointer transition-colors"
              title={soundEnabled ? 'Mute UNO SFX' : 'Enable UNO SFX'}
            >
              {soundEnabled ? <Volume2 size={15} className="text-emerald-400" /> : <VolumeX size={15} className="text-rose-400" />}
            </button>
            <button
              type="button"
              onClick={() => handleResetMatch(activeState.betAmount)}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-amber-300 cursor-pointer transition-colors"
              title="New Deal"
            >
              <RotateCcw size={15} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/40 text-rose-300 cursor-pointer transition-colors"
              title="Close UNO"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* MODE & BET BAR (₹2 & ₹4 BET PILLS) */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-5 py-2 bg-black/35 border-b border-white/10 text-[11px] shrink-0">
          <div className="flex items-center gap-1 bg-black/40 p-1 rounded-xl border border-white/10">
            {[
              { id: 'online', label: 'Online 2P', Icon: Users },
              { id: 'bot', label: 'Vs Bot', Icon: Bot },
              { id: 'pass', label: 'Pass & Play', Icon: Handshake }
            ].map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setPlayMode(id);
                  if (id !== 'online') {
                    botRewardSentRef.current = false;
                    const fresh = buildInitialUnoDeal({ H: 0, A: 0 }, 2.0);
                    if (id === 'bot') {
                      fresh.turn = myId;
                      fresh.statusMsg = `Bot match ready! ${isCurrentAdmin ? 'Darsh' : (activeDoraName || 'Dora')} plays first.`;
                    }
                    setLocalGame(fresh);
                  }
                }}
                className={`flex items-center gap-1 px-2 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                  playMode === id
                    ? 'bg-gradient-to-r from-red-500 to-amber-500 text-black shadow'
                    : 'text-gray-300 hover:text-white'
                }`}
              >
                <Icon size={12} />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {playMode === 'bot' ? (
            <div className="bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 px-2.5 py-1 rounded-xl font-extrabold flex items-center gap-1.5">
              <span>🤖 Win vs Bot: +1 💖</span>
              <span className="text-[10px] text-gray-300 font-semibold">(Lose: ₹0)</span>
            </div>
          ) : (
            <div className="flex items-center gap-1 bg-black/40 p-1 rounded-xl border border-white/10">
              {[0, 2, 4].map((bet) => (
                <button
                  key={bet}
                  type="button"
                  onClick={() => handleChangeBet(bet)}
                  className={`px-2.5 py-1 rounded-lg font-extrabold transition-all cursor-pointer ${
                    Number(activeState.betAmount) === bet
                      ? 'bg-emerald-500 text-black shadow-[0_0_12px_rgba(16,185,129,0.5)]'
                      : 'text-gray-300 hover:bg-white/10'
                  }`}
                >
                  {bet === 0 ? 'Friendly' : `₹${bet} Win`}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* MAIN TABLE PLAY AREA */}
        <div className="relative flex-1 flex flex-col justify-between p-3 sm:p-5 gap-3 overflow-y-auto">
          {/* OPPONENT ZONE */}
          <div className="flex flex-col items-center gap-1.5">
            <div className="w-full flex items-center justify-between px-2">
              <div
                className={`flex items-center gap-2 px-3 py-1 rounded-full border transition-all ${
                  activeState.turn === oppPerspective && !activeState.winner
                    ? 'bg-amber-500/20 border-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.35)] animate-pulse'
                    : 'bg-white/5 border-white/10'
                }`}
              >
                <span className="text-xs font-black text-white">{getPlayerLabel(oppPerspective)}</span>
                <span className="text-[11px] font-mono bg-black/50 px-2 py-0.5 rounded-full text-amber-300">
                  {oppHand.length} {oppHand.length === 1 ? 'card' : 'cards'}
                </span>
                {activeState.unoCalled?.[oppPerspective] && (
                  <span className="text-[10px] font-black bg-red-600 text-white px-1.5 py-0.5 rounded-md animate-bounce">
                    UNO!
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 text-xs font-bold bg-black/40 border border-white/10 px-3 py-1 rounded-full">
                <span className="text-sky-300">Darsh: {activeState.scores?.H || 0}</span>
                <span className="text-gray-500">|</span>
                <span className="text-pink-300">{playMode === 'bot' ? 'Bot' : (activeDoraName || 'Dora')}: {activeState.scores?.A || 0}</span>
              </div>
            </div>

            {/* Opponent Face-Down Cards */}
            <div className="flex items-center justify-center h-16 sm:h-20 max-w-full overflow-hidden px-4">
              {oppHand.map((c, idx) => (
                <div
                  key={c.id || idx}
                  className="w-10 sm:w-12 h-14 sm:h-[68px] -ml-4 first:ml-0 transition-transform duration-300"
                  style={{
                    transform: `rotate(${(idx - (oppHand.length - 1) / 2) * 2.2}deg)`
                  }}
                >
                  <img
                    src="/uno/cards/UNO_CARD.png"
                    alt="UNO Back"
                    className="w-full h-full object-contain rounded-lg shadow-lg border border-white/20"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* CENTER TABLE: DRAW PILE + ACTIVE CARD + ACTION CONTROLS */}
          <div className="relative flex items-center justify-center gap-5 sm:gap-10 py-3">
            {/* Active Color Ambient Halo */}
            <div
              className={`absolute w-48 h-48 sm:w-56 sm:h-56 rounded-full blur-2xl opacity-30 pointer-events-none transition-colors duration-500 ${colorStyle.bg}`}
            />

            {/* DRAW PILE */}
            <div className="relative flex flex-col items-center gap-1.5 z-10">
              <button
                type="button"
                disabled={!isMyTurn || Boolean(activeState.choosingColor) || Boolean(activeState.pendingDrawnCard)}
                onClick={() => executeDraw(activePerspective)}
                className={`group relative w-20 sm:w-24 h-28 sm:h-34 rounded-2xl transition-all duration-200 ${
                  isMyTurn && !activeState.choosingColor && !activeState.pendingDrawnCard
                    ? 'cursor-pointer hover:-translate-y-1.5 active:scale-95 ring-2 ring-amber-300/70 hover:ring-amber-300 shadow-[0_12px_30px_rgba(0,0,0,0.8)]'
                    : 'opacity-70 cursor-not-allowed'
                }`}
                title={activeState.stack > 0 ? `Draw +${activeState.stack} stack cards` : 'Draw 1 card'}
              >
                <img
                  src="/uno/cards/UNO_CARD.png"
                  alt="Draw Deck"
                  className="w-full h-full object-contain rounded-2xl"
                />
                {activeState.stack > 0 && isMyTurn && (
                  <span className="absolute -top-2 -right-2 bg-red-600 border-2 border-white text-white text-xs font-black px-2 py-0.5 rounded-full animate-bounce shadow-lg">
                    +{activeState.stack}
                  </span>
                )}
              </button>
              <span className="text-[10px] font-bold text-gray-300 tracking-wide">
                {activeState.stack > 0 && isMyTurn ? `TAKE +${activeState.stack}` : `DECK (${activeState.drawPile?.length || 0})`}
              </span>
            </div>

            {/* DISCARD / CURRENT CARD */}
            <div className="relative flex flex-col items-center gap-1.5 z-10">
              <div
                className={`relative w-22 sm:w-28 h-32 sm:h-40 rounded-2xl p-1 ring-4 ${colorStyle.ring} transition-all duration-300 ${
                  cardDropAnim ? 'scale-110 -rotate-3' : 'scale-100 rotate-0'
                }`}
              >
                <img
                  src={getCardAssetSrc(activeState.currentCard, activeState.activeColor, true)}
                  alt="Current UNO Card"
                  className="w-full h-full object-contain rounded-xl drop-shadow-2xl"
                />
                {activeState.stack > 0 && (
                  <div className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 bg-gradient-to-r from-red-600 to-amber-500 text-white text-[11px] font-black px-2.5 py-0.5 rounded-full border border-white/60 shadow-lg whitespace-nowrap animate-pulse">
                    STACK +{activeState.stack}
                  </div>
                )}
              </div>
              <div className={`text-[10px] font-black px-2.5 py-0.5 rounded-full border ${colorStyle.pill} uppercase tracking-wider`}>
                Active: {colorStyle.label}
              </div>
            </div>

            {/* RIGHT SIDE UNO! & CATCH BUTTONS */}
            <div className="flex flex-col items-center gap-2 z-10">
              {showCallUnoBtn && (
                <button
                  type="button"
                  onClick={() => handlePressUnoButton(activePerspective, false)}
                  className="group flex flex-col items-center cursor-pointer active:scale-90 transition-transform animate-bounce"
                  title="Call UNO before playing or right at 1 card!"
                >
                  <img
                    src="/uno/ui/call_uno.png"
                    alt="Call UNO!"
                    className="w-16 sm:w-20 h-auto drop-shadow-[0_0_18px_rgba(251,191,36,0.8)]"
                  />
                  <span className="text-[10px] font-black text-amber-300 -mt-1">SHOUT UNO!</span>
                </button>
              )}

              {showCatchOppBtn && (
                <button
                  type="button"
                  onClick={() => handlePressUnoButton(activePerspective, true)}
                  className="group flex flex-col items-center cursor-pointer active:scale-90 transition-transform animate-pulse"
                  title="Catch opponent who forgot to call UNO (+2 penalty)!"
                >
                  <img
                    src="/uno/ui/catch_uno.png"
                    alt="Catch Opponent!"
                    className="w-16 sm:w-20 h-auto drop-shadow-[0_0_18px_rgba(239,68,68,0.9)]"
                  />
                  <span className="text-[10px] font-black text-rose-300 bg-red-950/90 px-2 py-0.5 rounded-full border border-rose-400">
                    CATCH (+2)!
                  </span>
                </button>
              )}
            </div>

            {/* CENTER ACTION FX OVERLAY (SKIP / REVERSE / +2 / +4 / CATCH) */}
            {centerFx && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center z-30 animate-in zoom-in-75 fade-in duration-200">
                {centerFx.img && (
                  <img
                    src={centerFx.img}
                    alt="UNO Action"
                    className="w-24 sm:w-28 h-24 sm:h-28 object-contain drop-shadow-[0_0_30px_rgba(255,255,255,0.85)]"
                  />
                )}
                {centerFx.badge && (
                  <div className="mt-1 px-4 py-1.5 rounded-full bg-black/90 border-2 border-amber-400 text-amber-300 font-black text-xs sm:text-sm shadow-2xl tracking-wider uppercase">
                    {centerFx.badge}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* STATUS BANNER + PENDING DRAWN CARD BAR */}
          <div className="flex flex-col items-center gap-2">
            <div className="w-full max-w-lg text-center px-3 py-1.5 rounded-xl bg-black/50 border border-white/10 text-xs font-semibold text-gray-200 flex items-center justify-center gap-2">
              {isMyTurn ? (
                <Sparkles size={13} className="text-amber-400 shrink-0 animate-spin" />
              ) : (
                <ShieldAlert size={13} className="text-sky-400 shrink-0" />
              )}
              <span className="truncate">{activeState.statusMsg}</span>
            </div>

            {pendingCardObj && isMyTurn && (
              <div className="flex items-center gap-2 bg-amber-500/20 border border-amber-400/70 px-3 py-1.5 rounded-2xl shadow-lg animate-in fade-in slide-in-from-bottom-2">
                <span className="text-xs font-bold text-amber-200">
                  Playable card drawn!
                </span>
                <button
                  type="button"
                  onClick={() => executePlayCard(activePerspective, pendingCardObj)}
                  className="px-3 py-1 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-black cursor-pointer active:scale-95 transition-all"
                >
                  Play Now
                </button>
                <button
                  type="button"
                  onClick={() => executeKeepDrawnCard(activePerspective)}
                  className="px-3 py-1 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer active:scale-95 transition-all"
                >
                  Keep & Pass
                </button>
              </div>
            )}
          </div>

          {/* PLAYER HAND */}
          <div className="flex flex-col items-center gap-1.5">
            <div className="w-full flex items-center justify-between px-2">
              <div
                className={`flex items-center gap-2 px-3 py-1 rounded-full border transition-all ${
                  isMyTurn
                    ? 'bg-emerald-500/20 border-emerald-400 shadow-[0_0_16px_rgba(16,185,129,0.35)]'
                    : 'bg-white/5 border-white/10'
                }`}
              >
                <span className="text-xs font-black text-white">
                  {getPlayerLabel(activePerspective)} {playMode === 'pass' ? '(Current Turn)' : '(You)'}
                </span>
                <span className="text-[11px] font-mono bg-black/50 px-2 py-0.5 rounded-full text-emerald-300">
                  {myHand.length} {myHand.length === 1 ? 'card' : 'cards'}
                </span>
                {activeState.unoCalled?.[activePerspective] && (
                  <span className="text-[10px] font-black bg-red-600 text-white px-1.5 py-0.5 rounded-md">
                    UNO!
                  </span>
                )}
              </div>
              {isMyTurn && (
                <span className="text-[11px] font-black text-amber-300 animate-pulse">
                  ★ YOUR TURN
                </span>
              )}
            </div>

            <div className="w-full overflow-x-auto pb-2 pt-4 px-3 flex items-center justify-start sm:justify-center scrollbar-thin scrollbar-thumb-white/20">
              <div className="flex items-end mx-auto">
                {myHand.map((card) => {
                  const playable =
                    isMyTurn &&
                    !activeState.choosingColor &&
                    canPlayUnoCard(card, activeState.currentCard, activeState.activeColor, activeState.stack);
                  const isPendingHighlighted = activeState.pendingDrawnCard === card.id;

                  return (
                    <button
                      key={card.id}
                      type="button"
                      disabled={!playable}
                      onClick={() => executePlayCard(activePerspective, card)}
                      className={`relative w-14 sm:w-[70px] h-20 sm:h-24 -ml-3.5 first:ml-0 rounded-xl transition-all duration-200 shrink-0 ${
                        playable
                          ? `cursor-pointer hover:-translate-y-4 hover:z-20 active:scale-95 ${
                              isPendingHighlighted
                                ? ' -translate-y-3 ring-3 ring-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.8)]'
                                : ' -translate-y-1.5 hover:shadow-[0_12px_25px_rgba(251,191,36,0.45)]'
                            }`
                          : 'opacity-45 grayscale-[30%] cursor-not-allowed translate-y-1'
                      }`}
                    >
                      <img
                        src={getCardAssetSrc(card, activeState.activeColor, false)}
                        alt={`${card.color} ${card.type}`}
                        className="w-full h-full object-contain rounded-xl shadow-xl"
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* WILD COLOR PICKER OVERLAY */}
          {activeState.choosingColor === activePerspective && !activeState.winner && (
            <div className="absolute inset-0 z-40 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
              <div className="bg-[#1b1218] border border-amber-400/40 rounded-3xl p-5 max-w-xs w-full text-center shadow-2xl space-y-4">
                <h3 className="text-base font-black text-amber-300 tracking-wide">
                  Choose Wild Color 🎨
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  {UNO_COLORS.map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => executeChooseColor(activePerspective, col)}
                      className={`${COLOR_STYLES[col].bg} hover:brightness-110 active:scale-95 text-white font-black py-4 rounded-2xl shadow-lg border-2 border-white/50 text-sm tracking-wider cursor-pointer transition-all`}
                    >
                      {COLOR_STYLES[col].label.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* WINNER OVERLAY */}
          {activeState.winner && (
            <div className="absolute inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-in zoom-in-95 duration-300">
              <div className="bg-gradient-to-b from-[#2b1218] to-[#12090d] border-2 border-amber-400/60 rounded-3xl p-6 max-w-sm w-full text-center shadow-[0_0_60px_rgba(251,191,36,0.35)] space-y-4">
                <div className="flex flex-col items-center">
                  <img
                    src="/uno/ui/crown.png"
                    alt="Winner Crown"
                    className="w-20 h-20 object-contain drop-shadow-[0_0_20px_rgba(251,191,36,0.9)] animate-bounce"
                  />
                  <img src="/uno/ui/winner.png" alt="Winner" className="h-9 object-contain -mt-2" />
                </div>

                <div>
                  <h3 className="text-xl font-black text-amber-300">
                    {getPlayerLabel(activeState.winner)} Wins UNO! 🎉
                  </h3>
                  {playMode === 'bot' ? (
                    activeState.winner === myId ? (
                      <p className="text-xs text-emerald-300 font-bold mt-1">
                        +1 Love Balance Earned! 💖 (No Loss Risk)
                      </p>
                    ) : (
                      <p className="text-xs text-sky-300 font-semibold mt-1">
                        Bot won this round — Zero Love Balance deducted! Try again!
                      </p>
                    )
                  ) : Number(activeState.betAmount) > 0 && playMode === 'online' ? (
                    <p className="text-xs text-emerald-300 font-bold mt-1">
                      Love Balance Pot +₹{Number(activeState.betAmount).toFixed(2)} awarded! 💖
                    </p>
                  ) : (
                    <p className="text-xs text-gray-300 mt-1">
                      Clean sweep! Ready for another round?
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleResetMatch(activeState.betAmount)}
                    className="flex-1 bg-gradient-to-r from-amber-500 to-rose-500 hover:brightness-110 text-black font-black py-2.5 rounded-2xl shadow-lg cursor-pointer active:scale-95 transition-all text-sm"
                  >
                    Play Again 🃏
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2.5 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-bold text-sm cursor-pointer transition-colors"
                  >
                    Exit
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
