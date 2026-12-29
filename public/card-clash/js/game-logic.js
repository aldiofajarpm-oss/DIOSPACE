function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function createDeck() {
  const deck = [];
  let id = 1;
  for (const color of CARD_COLORS) {
    deck.push({ id: id++, color, value: '0' });
    for (let n = 1; n <= 9; n++) {
      deck.push({ id: id++, color, value: String(n) });
      deck.push({ id: id++, color, value: String(n) });
    }
    for (const sp of SPECIAL_VALUES) {
      deck.push({ id: id++, color, value: sp });
      deck.push({ id: id++, color, value: sp });
    }
  }
  for (let i = 0; i < 4; i++) {
    deck.push({ id: id++, color: 'wild', value: 'wild' });
    deck.push({ id: id++, color: 'wild', value: 'draw4' });
  }
  return shuffle(deck);
}

function createInitialState(mode = 'bot') {
  const deck = createDeck();
  const p1Hand = deck.splice(0, 7);
  const p2Hand = deck.splice(0, 7);

  let firstIdx = deck.findIndex(c => c.color !== 'wild' && !SPECIAL_VALUES.includes(c.value));
  if (firstIdx === -1) firstIdx = 0;
  const firstCard = deck.splice(firstIdx, 1)[0];

  return {
    mode,
    deck,
    discardPile: [firstCard],
    hands: { p1: p1Hand, p2: p2Hand },
    currentTurn: 'p1',
    activeColor: firstCard.color,
    pendingDraw: 0,
    lastCardCalled: { p1: false, p2: false },
    winner: null,
    stats: {
      p1MaxCards: 7,
      p2MaxCards: 7,
      p1Stacked: false,
      p2Stacked: false,
      forgotLastCard: false
    }
  };
}

function getTopCard(state) {
  return state.discardPile[state.discardPile.length - 1];
}

function refillDeckIfNeeded(state) {
  if (state.deck.length > 0) return;
  if (state.discardPile.length <= 1) return;
  const top = state.discardPile.pop();
  state.deck = shuffle(state.discardPile);
  state.discardPile = [top];
}

function drawCards(state, player, count) {
  const drawn = [];
  for (let i = 0; i < count; i++) {
    refillDeckIfNeeded(state);
    if (state.deck.length === 0) break;
    const card = state.deck.pop();
    state.hands[player].push(card);
    drawn.push(card);
  }
  state.lastCardCalled[player] = false;
  if (player === 'p1') {
    state.stats.p1MaxCards = Math.max(state.stats.p1MaxCards, state.hands.p1.length);
  } else {
    state.stats.p2MaxCards = Math.max(state.stats.p2MaxCards, state.hands.p2.length);
  }
  return drawn;
}

function canPlayCard(card, topCard, activeColor, pendingDraw) {
  if (pendingDraw > 0) {
    return card.value === 'draw2' || card.value === 'draw4';
  }
  if (card.color === 'wild') return true;
  return card.color === activeColor || card.value === topCard.value;
}

function applyPlayCard(state, player, cardId, chosenColor = null) {
  const hand = state.hands[player];
  const idx = hand.findIndex(c => c.id === cardId);
  if (idx === -1) return { ok: false };

  const card = hand[idx];
  const top = getTopCard(state);
  if (!canPlayCard(card, top, state.activeColor, state.pendingDraw)) {
    return { ok: false };
  }

  const opponent = player === 'p1' ? 'p2' : 'p1';
  const wasStacking = state.pendingDraw > 0;

  hand.splice(idx, 1);
  state.discardPile.push(card);
  state.activeColor = card.color === 'wild' ? (chosenColor || 'rose') : card.color;

  if (wasStacking) {
    if (player === 'p1') state.stats.p1Stacked = true;
    else state.stats.p2Stacked = true;
  }

  if (hand.length !== 1) {
    state.lastCardCalled[player] = false;
  }

  if (hand.length === 0) {
    state.winner = player;
    return { ok: true, card, won: true };
  }

  if (card.value === 'skip' || card.value === 'reverse') {
    state.currentTurn = player;
  } else if (card.value === 'draw2') {
    state.pendingDraw += 2;
    state.currentTurn = opponent;
  } else if (card.value === 'draw4') {
    state.pendingDraw += 4;
    state.currentTurn = opponent;
  } else {
    state.currentTurn = opponent;
  }

  return { ok: true, card, won: false };
}

function computeAchievements(state) {
  const badges = [];
  const winner = state.winner;
  if (winner === 'p1' && state.stats.p1Stacked) badges.push('🔥 Raja Tumpuk (+2/+4)');
  if (winner === 'p2' && state.stats.p2Stacked) badges.push('🔥 Raja Tumpuk (+2/+4)');
  if (winner === 'p1' && state.stats.p1MaxCards >= 9) badges.push('✨ Comeback Tipis');
  if (winner === 'p2' && state.stats.p2MaxCards >= 9) badges.push('✨ Comeback Tipis');
  if (state.stats.forgotLastCard) badges.push('😅 Lupa Teriakin Last Card');
  if (badges.length === 0) badges.push('💜 Couple Gamer');
  return badges;
}
