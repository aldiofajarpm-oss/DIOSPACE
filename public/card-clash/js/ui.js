function createCardElement(card, playable = false, disabled = false) {
  const el = document.createElement('div');
  el.className = `card card-art card-${card.color}`;
  if (playable) el.classList.add('playable');
  if (disabled) el.classList.add('disabled');
  el.dataset.id = card.id;
  el.style.backgroundImage = `url(img/${card.color}_${card.value}.webp)`;
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', `${card.color} ${VALUE_LABEL[card.value] || card.value}`);
  return el;
}

// Preload semua kartu supaya tidak kedip saat muncul.
for (const c of CARD_COLORS) for (const v of ['0','1','2','3','4','5','6','7','8','9', ...SPECIAL_VALUES]) new Image().src = `img/${c}_${v}.webp`;
for (const n of ['back', 'wild_wild', 'wild_draw4']) new Image().src = `img/${n}.webp`;

function showToast(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.remove('hidden');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => toast.classList.add('hidden'), 1800);
}
