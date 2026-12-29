// Efek serangan: +2/+4 (ledakan) dan STOP/Reverse (segel neon). Dipanggil dari anim.js.
const FX = (() => {
  const LAND_MS = 420;   // sama dengan lama kartu meluncur di anim.js
  const DRAW_MS = 1300;
  const STOP_MS = 1100;
  const GIF_MS = 1200;

  const layer = document.createElement('div');
  layer.className = 'fx-layer';
  layer.setAttribute('aria-hidden', 'true');
  document.body.appendChild(layer);
  const app = document.getElementById('app');

  let timers = [];
  let busyUntil = 0;
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  const rand = (a, b) => a + Math.random() * (b - a);

  // Slot GIF: aktif hanya kalau filenya benar-benar ada dan bisa dimuat.
  const gifs = {};
  for (const [key, id] of [['draw4', 'fx-gif-plus4'], ['stop', 'fx-gif-stop']]) {
    const img = document.getElementById(id);
    const url = img.getAttribute('src');
    fetch(url)
      .then(r => (r.ok && r.headers.get('content-type')?.includes('image/gif') ? r.blob() : null))
      .then(blob => { if (blob) gifs[key] = { img, blob }; })
      .catch(() => {});
  }

  function clear() {
    timers.forEach(clearTimeout);
    timers = [];
    busyUntil = 0;
    layer.textContent = '';
    app.classList.remove('shake-heavy', 'shake-light');
    Object.values(gifs).forEach(g => { g.img.hidden = true; });
  }

  function shake(cls, pattern) {
    app.classList.remove('shake-heavy', 'shake-light');
    void app.offsetWidth; // mulai ulang animasi
    app.classList.add(cls);
    later(() => app.classList.remove(cls), 600);
    try { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(pattern); } catch {}
  }

  function add(parent, cls, vars = {}) {
    const el = document.createElement('i');
    el.className = cls;
    for (const k in vars) el.style.setProperty(`--${k}`, vars[k]);
    parent.appendChild(el);
    return el;
  }

  function bits(root, count, kind, colors, dur) {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + rand(-.2, .2);
      const dist = rand(110, 290);
      const shard = kind === 'shard';
      add(root, `fx-bit fx-${kind}`, {
        dx: `${Math.cos(angle) * dist}px`, dy: `${Math.sin(angle) * dist}px`,
        a: `${angle}rad`, spin: shard ? `${rand(-260, 260)}deg` : '0deg',
        w: `${shard ? rand(10, 24) : rand(12, 30)}px`, h: `${shard ? rand(12, 28) : rand(2, 4)}px`,
        c: colors[i % colors.length], t: `${rand(.55, dur / 1000 - .15)}s`, d: `${rand(0, .1)}s`
      });
    }
  }

  // Petir: garis patah acak dari tengah.
  function bolts(root, color) {
    let d = '';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + rand(-.35, .35);
      d += 'M170 170';
      for (let r = 40; r <= 170; r += 26) {
        const j = rand(-.22, .22);
        d += ` L${(170 + Math.cos(a + j) * r).toFixed(1)} ${(170 + Math.sin(a + j) * r).toFixed(1)}`;
      }
    }
    root.insertAdjacentHTML('beforeend',
      `<svg class="fx-bolts" viewBox="0 0 340 340"><path d="${d}" stroke="${color}" stroke-width="7" opacity=".35"/><path d="${d}" stroke="#fff" stroke-width="1.8"/></svg>`);
  }

  function scene(x, y, dur) {
    const root = document.createElement('div');
    root.className = 'fx';
    root.style.cssText = `--x:${x}px; --y:${y}px; --dur:${dur}ms`;
    root.innerHTML = '<div class="fx-dim"></div>';
    layer.appendChild(root);
    return root;
  }

  function flash(root, color) {
    const el = document.createElement('div');
    el.className = 'fx-flash';
    el.style.setProperty('--flash', color);
    root.appendChild(el);
  }

  function label(root, cls, html, x, y) {
    const el = document.createElement('div');
    el.className = cls;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.innerHTML = `<span>${html}</span>`;
    root.appendChild(el);
  }

  function drawAttack(x, y, value, total) {
    const root = scene(x, y, DRAW_MS);
    flash(root, 'rgba(255, 190, 160, .9)');
    add(root, 'fx-rays', { ray: 'rgba(255, 214, 190, .55)' });
    add(root, 'fx-core', { core: '#ffd9bd', glow: 'rgba(240, 90, 126, .75)' });
    for (const d of ['0s', '.14s']) add(root, 'fx-wave', { ring: '#ffe0cc', glow: 'rgba(240, 120, 130, .8)', d });
    for (let i = 0; i < 6; i++) add(root, 'fx-smoke', { dx: `${rand(-120, 120)}px`, dy: `${rand(-90, 70)}px` });
    bolts(root, '#ff9d7a');
    bits(root, 30, 'spark', ['#ffe3d1', '#f0c9b7', '#f7a05a', '#f05a7e'], DRAW_MS);
    const n = value === 'draw4' ? 4 : 2;
    label(root, 'fx-num', `<b>+${n}</b>${total > n ? `<small>TOTAL +${total}</small>` : ''}`, x, y);
    shake('shake-heavy', [90, 40, 160]);
  }

  function stopAttack(x, y, value) {
    const root = scene(x, y, STOP_MS);
    flash(root, 'rgba(182, 108, 255, .9)');
    add(root, 'fx-rays', { ray: 'rgba(225, 205, 245, .38)' });
    add(root, 'fx-swirl');
    add(root, 'fx-wave', { ring: '#d9a8ff', glow: 'rgba(155, 93, 229, .85)' });
    bolts(root, '#b66cff');
    bits(root, 18, 'shard', ['#f0c9b7', '#e2a58f', '#fbe4d8'], STOP_MS);
    bits(root, 14, 'spark', ['#d9a8ff', '#b66cff'], STOP_MS);
    label(root, 'fx-seal',
      `<b>STOP!</b><svg viewBox="0 0 64 64" fill="none" stroke="#fff" stroke-width="8"><circle cx="32" cy="32" r="25"/><path d="M15 49 49 15"/></svg><small>${value === 'reverse' ? 'ARAH DIBALIK' : 'DILEWATI'}</small>`,
      x, y);
    shake('shake-light', 70);
  }

  function showGif(gif, y, key) {
    const url = URL.createObjectURL(gif.blob); // URL baru supaya GIF mulai dari frame pertama
    gif.img.src = url;
    gif.img.style.top = `${y}px`;
    gif.img.hidden = false;
    shake(key === 'stop' ? 'shake-light' : 'shake-heavy', key === 'stop' ? 70 : [90, 40, 160]);
    later(() => { gif.img.hidden = true; URL.revokeObjectURL(url); }, GIF_MS);
  }

  return {
    // value: nilai kartu yang baru dimainkan; total: tumpukan pendingDraw.
    play(value, total) {
      const isStop = value === 'skip' || value === 'reverse';
      if (!isStop && value !== 'draw2' && value !== 'draw4') return;
      clear();
      const key = isStop ? 'stop' : value;
      const dur = gifs[key] ? GIF_MS : isStop ? STOP_MS : DRAW_MS;
      busyUntil = performance.now() + LAND_MS + dur;
      later(() => {
        const r = document.querySelector('.table-center').getBoundingClientRect();
        const x = r.left + r.width / 2;
        const y = r.top + r.height / 2;
        if (isStop) SoundFX.stamp();
        else SoundFX.boom(value === 'draw4');
        if (gifs[key]) showGif(gifs[key], y, key);
        else if (isStop) stopAttack(x, y, value);
        else drawAttack(x, y, value, total);
        later(() => { layer.textContent = ''; }, dur);
      }, LAND_MS);
    },
    // Sisa waktu efek, dipakai untuk menunda giliran bot, tirai, dan layar menang.
    remaining: () => Math.max(0, busyUntil - performance.now()),
    clear
  };
})();
