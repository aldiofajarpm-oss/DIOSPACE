let state = createInitialState('bot');
let pendingWildCardId = null;
let viewerPlayer = 'p1';
let timers = [];
// Semua jeda dicatat supaya bisa dibatalkan saat restart / ganti mode.
const later = (fn, ms) => timers.push(setTimeout(fn, ms));

function resetGame(mode) {
  timers.forEach(clearTimeout);
  timers = [];
  state = createInitialState(mode);
  viewerPlayer = 'p1';
  pendingWildCardId = null;
  ['wildModal', 'winModal', 'passModal'].forEach(k => els[k].classList.add('hidden'));
  render();
}

function showCurtain() {
  els.passText.textContent = `Serahkan HP ke ${getNames()[state.currentTurn]}`;
  els.passModal.classList.remove('hidden');
}

// Bot menangkap kalau kamu telat teriak.
function botCatch() {
  if (state.mode !== 'bot' || state.winner || state.hands.p1.length !== 1 || state.lastCardCalled.p1) return;
  drawCards(state, 'p1', 2);
  state.stats.forgotLastCard = true;
  SoundFX.special();
  showToast('Bot menangkapmu! Ambil 2 kartu');
  render();
}

const els = {
  btnMode: document.getElementById('btn-mode'),
  btnMute: document.getElementById('btn-mute'),
  btnRestart: document.getElementById('btn-restart'),
  oppBadge: document.getElementById('opp-badge'),
  oppAvatar: document.getElementById('opp-avatar'),
  oppName: document.getElementById('opp-name'),
  oppStatus: document.getElementById('opp-status'),
  oppHand: document.getElementById('opp-hand'),
  oppCount: document.getElementById('opp-count'),
  selfBadge: document.getElementById('self-badge'),
  selfAvatar: document.getElementById('self-avatar'),
  selfName: document.getElementById('self-name'),
  selfStatus: document.getElementById('self-status'),
  selfCount: document.getElementById('self-count'),
  playerHand: document.getElementById('player-hand'),
  drawPile: document.getElementById('draw-pile'),
  drawLabel: document.getElementById('draw-label'),
  discardPile: document.getElementById('discard-pile'),
  colorDot: document.getElementById('color-dot'),
  turnBanner: document.getElementById('turn-banner'),
  btnLastCard: document.getElementById('btn-last-card'),
  btnCatch: document.getElementById('btn-catch'),
  wildModal: document.getElementById('wild-modal'),
  winModal: document.getElementById('win-modal'),
  winTitle: document.getElementById('win-title'),
  winSubtitle: document.getElementById('win-subtitle'),
  achievementList: document.getElementById('achievement-list'),
  btnPlayAgain: document.getElementById('btn-play-again'),
  passModal: document.getElementById('pass-modal'),
  passText: document.getElementById('pass-text'),
  btnPassReady: document.getElementById('btn-pass-ready')
};

// Profil dari DIO SPACE; nilai ini dipakai kalau halaman dibuka sendiri.
let profiles = { p1: { name: 'Kamu' }, p2: { name: 'Pasangan' } };
const BOT = { name: 'Bot', emoji: '🤖' };
const getProfile = id => (id === 'p2' && state.mode === 'bot' ? BOT : profiles[id]);
const getNames = () => ({ p1: getProfile('p1').name, p2: getProfile('p2').name });

function setAvatar(el, p) {
  el.textContent = '';
  el.classList.toggle('bordered', Boolean(p.border));
  const face = document.createElement('span');
  face.className = 'face';
  if (p.photo) {
    const img = document.createElement('img');
    img.src = p.photo;
    img.referrerPolicy = 'no-referrer';
    face.appendChild(img);
  } else face.textContent = p.emoji || p.name.slice(0, 1).toUpperCase();
  el.appendChild(face);
  if (p.border) {
    const frame = document.createElement('img');
    frame.className = 'frame';
    frame.src = p.border;
    frame.style.width = `${p.scale * 100}%`;
    el.appendChild(frame);
  }
}

window.addEventListener('message', e => {
  if (e.origin !== location.origin || e.data?.type !== 'profiles') return;
  profiles = { p1: e.data.p1, p2: e.data.p2 };
  render();
});

function render() {
  const names = getNames();
  const top = getTopCard(state);
  const self = state.mode === 'bot' ? 'p1' : viewerPlayer;
  const opp = self === 'p1' ? 'p2' : 'p1';
  const isSelfTurn = state.currentTurn === self && !state.winner;

  els.selfName.textContent = names[self];
  setAvatar(els.selfAvatar, getProfile(self));
  els.oppName.textContent = names[opp];
  setAvatar(els.oppAvatar, getProfile(opp));
  document.getElementById('color-name').textContent = COLOR_NAME[state.activeColor];

  els.selfBadge.classList.toggle('active', isSelfTurn);
  els.oppBadge.classList.toggle('active', !isSelfTurn && !state.winner);

  els.turnBanner.textContent = state.winner
    ? `${names[state.winner]} Menang!`
    : isSelfTurn
      ? (state.pendingDraw > 0 ? `Giliran Kamu • Balas atau +${state.pendingDraw}` : 'Giliran Kamu')
      : `Giliran ${names[opp]}`;

  els.selfStatus.textContent = isSelfTurn ? 'Pilih kartu yang cocok' : 'Menunggu...';
  els.oppStatus.textContent = !isSelfTurn ? 'Sedang memilih...' : 'Menunggu...';

  els.colorDot.style.background = COLOR_HEX[state.activeColor] || COLOR_HEX.rose;
  els.drawLabel.textContent = state.pendingDraw > 0 ? `+${state.pendingDraw}` : '+1';

  els.discardPile.innerHTML = '';
  els.discardPile.appendChild(createCardElement(top));

  els.oppHand.innerHTML = '';
  const oppLen = state.hands[opp].length;
  for (let i = 0; i < Math.min(oppLen, 10); i++) {
    const mini = document.createElement('div');
    mini.className = 'opp-mini-card';
    els.oppHand.appendChild(mini);
  }
  els.oppCount.textContent = `${oppLen} kartu`;

  const scrollX = els.playerHand.scrollLeft;
  els.playerHand.innerHTML = '';
  const selfHand = state.hands[self];
  els.selfCount.textContent = `${selfHand.length} kartu`;
  selfHand.forEach(card => {
    const valid = isSelfTurn && canPlayCard(card, top, state.activeColor, state.pendingDraw);
    const cardEl = createCardElement(card, valid, !valid);
    if (valid) {
      cardEl.addEventListener('click', () => onPlayerCardClick(card));
    }
    els.playerHand.appendChild(cardEl);
  });

  els.playerHand.scrollLeft = scrollX;

  const canCallLast = selfHand.length === 1 && !state.lastCardCalled[self] && !state.winner;
  els.btnLastCard.classList.toggle('hidden', !canCallLast);

  const canCatch = oppLen === 1 && !state.lastCardCalled[opp] && !state.winner;
  els.btnCatch.classList.toggle('hidden', !canCatch);

  els.btnMode.textContent = state.mode === 'bot' ? 'Bot Mode' : 'Pass & Play';
}

function showWinModal() {
  SoundFX.win();
  const names = getNames();
  els.winTitle.textContent = `${names[state.winner]} Menang!`;
  els.winSubtitle.textContent = 'Pencapaian DIO SPACE ronde ini:';
  els.achievementList.innerHTML = '';
  computeAchievements(state).forEach(text => {
    const div = document.createElement('div');
    div.className = 'ach-badge';
    div.textContent = text;
    els.achievementList.appendChild(div);
  });
  els.winModal.classList.remove('hidden');
}

function maybeAdvanceTurn() {
  if (state.winner) {
    render();
    showWinModal();
    return;
  }

  if (state.mode === 'pass' && state.currentTurn !== viewerPlayer) {
    // Kalau tinggal 1 kartu, beri 2,5 detik untuk menekan LAST CARD sebelum layar ditutup.
    const needCall = state.hands[viewerPlayer].length === 1 && !state.lastCardCalled[viewerPlayer];
    if (needCall) later(showCurtain, 2500);
    else showCurtain();
  } else if (state.mode === 'bot') {
    if (state.hands.p1.length === 1 && !state.lastCardCalled.p1 && Math.random() < 0.75) later(botCatch, 2200);
    if (state.currentTurn === 'p2') later(runBotTurn, 850);
  }
  render();
}

function onPlayerCardClick(card) {
  if (card.color === 'wild') {
    pendingWildCardId = card.id;
    els.wildModal.classList.remove('hidden');
    return;
  }
  const activePlayer = state.mode === 'bot' ? 'p1' : viewerPlayer;
  const res = applyPlayCard(state, activePlayer, card.id);
  if (!res.ok) return;

  if (SPECIAL_VALUES.includes(card.value)) SoundFX.special();
  else SoundFX.playCard();

  if (card.value === 'skip' || card.value === 'reverse') {
    showToast('Giliran lanjut lagi!');
  }
  maybeAdvanceTurn();
}

function runBotTurn() {
  if (state.winner || state.currentTurn !== 'p2' || state.mode !== 'bot') return;
  const top = getTopCard(state);
  const playable = state.hands.p2.filter(c => canPlayCard(c, top, state.activeColor, state.pendingDraw));

  if (playable.length === 0) {
    const count = state.pendingDraw > 0 ? state.pendingDraw : 1;
    drawCards(state, 'p2', count);
    SoundFX.drawCard();
    showToast(`Bot ambil ${count} kartu`);
    state.pendingDraw = 0;
    state.currentTurn = 'p1';
    render();
    return;
  }

  const chosen = playable[0];
  let chosenColor = 'rose';
  if (chosen.color === 'wild') {
    const counts = { rose: 0, plum: 0, mint: 0, gold: 0 };
    state.hands.p2.forEach(c => { if (counts[c.color] !== undefined) counts[c.color]++; });
    chosenColor = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
  }

  applyPlayCard(state, 'p2', chosen.id, chosenColor);
  if (chosen.color === 'wild' || SPECIAL_VALUES.includes(chosen.value)) SoundFX.special();
  else SoundFX.playCard();

  if (state.hands.p2.length === 1 && Math.random() < 0.7) {
    state.lastCardCalled.p2 = true;
    SoundFX.lastCard();
    showToast('Bot teriak LAST CARD!');
  }

  maybeAdvanceTurn();
}

els.drawPile.addEventListener('click', () => {
  const self = state.mode === 'bot' ? 'p1' : viewerPlayer;
  if (state.winner || state.currentTurn !== self) return;
  const count = state.pendingDraw > 0 ? state.pendingDraw : 1;
  drawCards(state, self, count);
  SoundFX.drawCard();
  showToast(`Ambil ${count} kartu`);
  state.pendingDraw = 0;
  state.currentTurn = self === 'p1' ? 'p2' : 'p1';
  maybeAdvanceTurn();
});

document.querySelectorAll('.pick-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const color = btn.dataset.color;
    els.wildModal.classList.add('hidden');
    if (!pendingWildCardId) return;
    const activePlayer = state.mode === 'bot' ? 'p1' : viewerPlayer;
    applyPlayCard(state, activePlayer, pendingWildCardId, color);
    pendingWildCardId = null;
    SoundFX.special();
    showToast(`Warna diganti ke ${COLOR_NAME[color]}`);
    maybeAdvanceTurn();
  });
});

els.btnLastCard.addEventListener('click', () => {
  const self = state.mode === 'bot' ? 'p1' : viewerPlayer;
  state.lastCardCalled[self] = true;
  SoundFX.lastCard();
  showToast('LAST CARD! Aman!');
  render();
});

els.btnCatch.addEventListener('click', () => {
  const self = state.mode === 'bot' ? 'p1' : viewerPlayer;
  const opp = self === 'p1' ? 'p2' : 'p1';
  if (state.hands[opp].length === 1 && !state.lastCardCalled[opp]) {
    drawCards(state, opp, 2);
    state.stats.forgotLastCard = true;
    SoundFX.special();
    showToast('Tertangkap! Lawan tarik +2 kartu!');
    render();
  }
});

els.btnMode.addEventListener('click', () => resetGame(state.mode === 'bot' ? 'pass' : 'bot'));

els.btnMute.addEventListener('click', () => {
  const isMuted = SoundFX.toggleMute();
  els.btnMute.textContent = isMuted ? '🔇' : '🔊';
});

els.btnRestart.addEventListener('click', () => resetGame(state.mode));
els.btnPlayAgain.addEventListener('click', () => resetGame(state.mode));
document.getElementById('btn-back').addEventListener('click', () => {
  if (window.parent !== window) window.parent.postMessage('card-clash:back', location.origin);
  else location.href = '/games';
});

els.btnPassReady.addEventListener('click', () => {
  viewerPlayer = state.currentTurn;
  els.passModal.classList.add('hidden');
  render();
});

render();

if (window.parent !== window) window.parent.postMessage('card-clash:ready', location.origin);
