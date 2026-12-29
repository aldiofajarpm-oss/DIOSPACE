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

  function beep(freq, duration = 0.08, type = 'triangle', gainVal = 0.08) {
    if (muted) return;
    ensureCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(gainVal, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  }

  return {
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    playCard() {
      beep(420, 0.07, 'triangle', 0.09);
      setTimeout(() => beep(620, 0.06, 'sine', 0.05), 35);
    },
    drawCard() {
      beep(280, 0.09, 'sine', 0.06);
    },
    special() {
      beep(520, 0.09, 'square', 0.05);
      setTimeout(() => beep(740, 0.12, 'triangle', 0.07), 60);
    },
    lastCard() {
      beep(660, 0.08, 'triangle', 0.08);
      setTimeout(() => beep(880, 0.14, 'triangle', 0.09), 80);
    },
    win() {
      [523, 659, 784, 1046].forEach((f, i) => {
        setTimeout(() => beep(f, 0.18, 'triangle', 0.09), i * 110);
      });
    }
  };
})();
