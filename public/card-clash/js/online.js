// Mode Online (mabar 2 HP). Halaman induk meneruskan pesan lewat Supabase Realtime.
// Satu HP jadi host ("wasit"): tamu hanya mengirim aksi, host yang menjalankan dan menyiarkan hasilnya.
const Online = (() => {
  const PING_MS = 2000;
  const TIMEOUT_MS = 7000;
  let ids = null;        // { me, partner }
  let lastSeen = 0;
  let timer = null;
  let ready = false;     // sudah punya permainan online

  const isHost = () => ids.me < ids.partner;
  const post = payload => window.parent.postMessage({ type: 'card-clash:net', payload }, location.origin);
  const send = msg => ids && post({ ...msg, from: ids.me });
  const publish = event => send({ t: 'state', state, event });
  const connected = () => Date.now() - lastSeen < TIMEOUT_MS;

  function status() {
    if (state.mode !== 'online') return els.netModal.classList.add('hidden');
    const ok = ready && connected();
    els.netModal.classList.toggle('hidden', ok);
    els.netText.textContent = ready
      ? 'Pasangan terputus. Menunggu tersambung lagi…'
      : 'Menunggu pasangan. Minta dia buka Games › Card Clash, lalu pilih Online.';
  }

  const ping = () => { send({ t: 'ping', ready }); status(); };

  function newGame(no) {
    const game = createInitialState('online');
    Object.assign(game, { no, rev: 0 });
    return game;
  }

  const mark = () => ({ top: getTopCard(state).id, winner: state.winner });

  // Gambar ulang, bunyi, pesan, dan layar menang. Dipakai di kedua HP.
  function refresh(before, event) {
    render();
    status();
    const top = getTopCard(state);
    if (event) {
      if (event.sound) SoundFX[event.sound]();
      else if (before && top.id !== before.top) SoundFX[top.color === 'wild' || SPECIAL_VALUES.includes(top.value) ? 'special' : 'playCard']();
      const text = event.by === viewerPlayer ? event.mine : event.theirs;
      if (text) showToast(text);
    }
    if (state.winner && !before?.winner) later(showWinModal, FX.remaining());
  }

  // Terima permainan baru, atau keadaan terbaru dari host.
  function load(game, event) {
    const fresh = !ready || game.no !== state.no;
    const before = fresh ? null : mark();
    if (fresh) {
      clearTimers();
      els.wildModal.classList.add('hidden');
      els.winModal.classList.add('hidden');
      pendingWildCardId = null;
      state = game;
    } else Object.assign(state, game); // objek lama dipertahankan supaya animasi & efek jalan
    ready = true;
    viewerPlayer = isHost() ? 'p1' : 'p2';
    refresh(before, event);
  }

  // Hanya berjalan di host.
  function perform(player, a) {
    if (a.type === 'restart') {
      load(newGame(state.no + 1), {});
      return publish({});
    }
    if (state.winner) return;
    const other = player === 'p1' ? 'p2' : 'p1';
    const name = getNames()[player];
    const before = mark();
    const event = { by: player };

    if (a.type === 'play') {
      if (state.currentTurn !== player || !applyPlayCard(state, player, a.id, a.color).ok) return;
      const card = getTopCard(state);
      if (card.color === 'wild') event.mine = event.theirs = `Warna diganti ke ${COLOR_NAME[state.activeColor]}`;
      else if (card.value === 'skip' || card.value === 'reverse') Object.assign(event, { mine: 'Giliran lanjut lagi!', theirs: `${name} main lagi` });
    } else if (a.type === 'draw') {
      if (state.currentTurn !== player) return;
      const count = state.pendingDraw > 0 ? state.pendingDraw : 1;
      drawCards(state, player, count);
      state.pendingDraw = 0;
      state.currentTurn = other;
      Object.assign(event, { sound: 'drawCard', mine: `Ambil ${count} kartu`, theirs: `${name} ambil ${count} kartu` });
    } else if (a.type === 'call') {
      if (state.hands[player].length !== 1 || state.lastCardCalled[player]) return;
      state.lastCardCalled[player] = true;
      Object.assign(event, { sound: 'lastCard', mine: 'LAST CARD! Aman!', theirs: `${name} teriak LAST CARD!` });
    } else if (a.type === 'catch') {
      if (state.hands[other].length !== 1 || state.lastCardCalled[other]) return;
      drawCards(state, other, 2);
      state.stats.forgotLastCard = true;
      Object.assign(event, { sound: 'special', mine: 'Tertangkap! Lawan tarik +2 kartu!', theirs: 'Kamu tertangkap! Ambil 2 kartu' });
    } else return;

    state.rev += 1;
    refresh(before, event);
    publish(event);
  }

  function receive(msg) {
    if (state.mode !== 'online' || !ids || msg.from !== ids.partner) return;
    const wasConnected = connected();
    lastSeen = Date.now();
    if (msg.t === 'ping') {
      if (isHost()) {
        if (ready) { if (!msg.ready || !wasConnected) publish({}); }
        else if (!msg.ready) { load(newGame(1), {}); publish({}); }
        // tamu masih menyimpan permainan: tunggu dia mengirimnya lewat 'restore'
      } else if (ready && !msg.ready) send({ t: 'restore', state });
      if (!wasConnected) ping();
    } else if (msg.t === 'state' && !isHost()) {
      if (!ready || msg.state.no !== state.no || msg.state.rev >= state.rev) load(msg.state, msg.event);
    } else if (msg.t === 'restore' && isHost() && !ready) {
      load(msg.state, {});
      publish({});
    } else if (msg.t === 'act' && isHost() && ready) perform('p2', msg.action);
    status();
  }

  return {
    setIds(next) { ids = next; },
    receive,
    act(action) {
      if (!ready || !connected()) return;
      if (isHost()) perform('p1', action);
      else send({ t: 'act', action });
    },
    start() {
      ready = false;
      lastSeen = 0;
      clearInterval(timer);
      timer = setInterval(ping, PING_MS);
      ping();
    },
    stop() {
      clearInterval(timer);
      ready = false;
      els.netModal.classList.add('hidden');
    }
  };
})();
