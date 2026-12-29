// Animasi kartu meluncur: main kartu, ambil kartu, dan bagi kartu. Membungkus render() dari main.js.
const baseRender = render;
let seen = { game: state, top: getTopCard(state).id, p1: 7, p2: 7 };

function flyCard(from, to, image, delay = 0) {
  const el = document.createElement('div');
  el.className = 'fly-card';
  Object.assign(el.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px`, backgroundImage: image });
  document.body.appendChild(el);
  const dx = to.left + to.width / 2 - from.left - from.width / 2;
  const dy = to.top + to.height / 2 - from.top - from.height / 2;
  el.animate([
    { transform: 'translate(0, 0) rotate(0deg) scale(1)' },
    { transform: `translate(${dx / 2}px, ${dy / 2 - 30}px) rotate(9deg) scale(1.15)`, offset: 0.5 },
    { transform: `translate(${dx}px, ${dy}px) rotate(0deg) scale(${to.height > 60 ? to.height / from.height : 0.5})` }
  ], { duration: 420, delay, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'both' }).onfinish = () => el.remove();
}

render = function () {
  const rect = el => el.getBoundingClientRect();
  const self = state.mode === 'bot' ? 'p1' : viewerPlayer;
  const top = getTopCard(state);
  const fresh = seen.game !== state;
  const played = !fresh && top.id !== seen.top;
  // Posisi kartu di tangan diambil sebelum layar digambar ulang.
  const inHand = played && els.playerHand.querySelector(`[data-id="${top.id}"]`);
  const from = played && rect(inHand || els.oppHand);
  if (fresh) { document.querySelectorAll('.fly-card').forEach(el => el.remove()); FX.clear(); }

  baseRender();

  if (played) {
    const card = els.discardPile.firstElementChild;
    const size = rect(card);
    const start = inHand ? from : { left: from.left + from.width / 2 - 20, top: from.top, width: 40, height: 55 };
    card.style.visibility = 'hidden';
    flyCard(start, size, card.style.backgroundImage);
    setTimeout(() => { card.style.visibility = ''; }, 420);
    FX.play(top.value, state.pendingDraw);
  }
  for (const id of ['p1', 'p2']) {
    const added = state.hands[id].length - (fresh ? 0 : seen[id]);
    const target = rect(id === self ? els.playerHand : els.oppHand);
    const to = { left: target.left + target.width / 2 - 25, top: target.top, width: 50, height: id === self ? 90 : 40 };
    for (let i = 0; i < Math.min(added, 7); i++) flyCard(rect(els.drawPile), to, 'url(img/back.webp)', i * 90);
  }
  seen = { game: state, top: top.id, p1: state.hands.p1.length, p2: state.hands.p2.length };
};

// Geser kartu ke atas untuk memainkannya (geser ke samping tetap untuk scroll).
let drag = null;
let swiped = false;
els.playerHand.addEventListener('pointerdown', e => {
  const card = e.target.closest('.card.playable');
  swiped = false;
  if (!card) return;
  card.setPointerCapture(e.pointerId);
  drag = { card, x: e.clientX, y: e.clientY };
});
els.playerHand.addEventListener('pointermove', e => {
  if (!drag) return;
  const dy = Math.min(0, e.clientY - drag.y);
  if (dy < -8) { swiped = true; drag.card.style.transform = `translate(${e.clientX - drag.x}px, ${dy}px) scale(1.08)`; }
});
function endDrag(e) {
  if (!drag) return;
  const { card, y } = drag;
  drag = null;
  if (e.type === 'pointerup' && e.clientY - y < -60) { swiped = false; card.click(); swiped = true; }
  card.style.transform = '';
}
els.playerHand.addEventListener('pointerup', endDrag);
els.playerHand.addEventListener('pointercancel', endDrag);
// Klik bawaan setelah geser yang batal tidak boleh memainkan kartu.
els.playerHand.addEventListener('click', e => { if (swiped) { e.stopPropagation(); swiped = false; } }, true);

render();
