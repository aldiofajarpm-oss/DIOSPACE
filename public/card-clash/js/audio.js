const SoundFX = (() => {
  let ctx = null;
  let muted = false;

  function ensureCtx() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) ctx = new AudioCtx();
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
  }

  // Nada yang meluncur dari satu frekuensi ke frekuensi lain.
  function sweep(from, to, start, duration, type, gainVal) {
    const t = ctx.currentTime + start;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + duration);
    gain.gain.setValueAtTime(gainVal, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration);
  }

  // Desis yang disaring: bahan ledakan, hentakan, dan petir.
  function noise(start, duration, filterType, from, to, gainVal) {
    const t = ctx.currentTime + start;
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * duration), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    src.buffer = buffer;
    filter.type = filterType;
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + duration);
    gain.gain.setValueAtTime(gainVal, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(t);
  }

  // Tepukan kartu di meja.
  function slap(start) {
    noise(start, 0.06, 'lowpass', 3200, 700, 0.45);
    sweep(190, 90, start, 0.07, 'sine', 0.18);
  }

  // Lonceng: nada dasar plus harmonik yang cepat hilang.
  function chime(freq, start, duration, gainVal) {
    sweep(freq, freq * 0.998, start, duration, 'sine', gainVal);
    sweep(freq * 2.76, freq * 2.75, start, duration * 0.4, 'sine', gainVal * 0.35);
  }

  function play(fn) {
    if (muted) return;
    ensureCtx();
    if (ctx) fn();
  }

  // HP baru mengizinkan suara setelah disentuh; buka sejak sentuhan pertama
  // supaya efek dari langkah lawan juga terdengar.
  document.addEventListener('pointerdown', ensureCtx);

  return {
    // +2 / +4: dentuman bass, ledakan, lalu percikan petir. +4 lebih berat.
    boom(big) {
      play(() => {
        const power = big ? 0.78 : 0.56;
        sweep(170, 32, 0, big ? 0.9 : 0.6, 'sine', 0.55 * power);
        noise(0, big ? 1 : 0.65, 'lowpass', 2600, 90, 0.5 * power);
        for (const d of big ? [0.14, 0.27, 0.45] : [0.14, 0.27]) noise(d, 0.07, 'highpass', 3500, 6000, 0.14);
        sweep(420, 840, 0.18, 0.3, 'sawtooth', 0.05);
      });
    },
    // STOP / Reverse: desing turun, hentakan stempel, lalu dengung neon.
    stamp() {
      play(() => {
        sweep(1400, 220, 0, 0.14, 'sawtooth', 0.07);
        sweep(150, 45, 0.13, 0.32, 'sine', 0.5);
        noise(0.13, 0.12, 'lowpass', 1800, 200, 0.4);
        sweep(622, 615, 0.16, 0.6, 'square', 0.035);
        sweep(932, 925, 0.16, 0.6, 'triangle', 0.05);
      });
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    // Kartu dilempar: desir di udara, lalu "tek" saat mendarat di meja (kartu meluncur 420 ms).
    playCard() {
      play(() => {
        noise(0, 0.2, 'bandpass', 900, 3800, 0.22);
        slap(0.38);
      });
    },
    // Ambil kartu: gesekan kertas dari tumpukan.
    drawCard() {
      play(() => {
        noise(0, 0.14, 'bandpass', 4200, 1400, 0.3);
        noise(0.1, 0.05, 'highpass', 2500, 3500, 0.12);
      });
    },
    // Kartu spesial / Wild: desir, tepukan, lalu kilau.
    special() {
      play(() => {
        noise(0, 0.32, 'bandpass', 500, 5200, 0.24);
        slap(0.38);
        [1568, 2093, 2637].forEach((f, i) => chime(f, 0.12 + i * 0.07, 0.3, 0.045));
      });
    },
    // LAST CARD: lonceng dua kali.
    lastCard() {
      play(() => {
        chime(988, 0, 0.45, 0.18);
        chime(1319, 0.14, 0.7, 0.18);
      });
    },
    // Menang: kocokan kartu, lalu lonceng naik.
    win() {
      play(() => {
        for (let i = 0; i < 12; i++) noise(i * 0.035, 0.04, 'bandpass', 2800, 1800, 0.16);
        [523, 659, 784, 1047].forEach((f, i) => chime(f, 0.45 + i * 0.12, i === 3 ? 1.1 : 0.5, 0.16));
      });
    }
  };
})();
