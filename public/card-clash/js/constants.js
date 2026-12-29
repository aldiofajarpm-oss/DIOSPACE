const CARD_COLORS = ['rose', 'plum', 'mint', 'gold'];
const SPECIAL_VALUES = ['skip', 'reverse', 'draw2'];

const COLOR_HEX = {
  rose: '#f05a7e',
  plum: '#9b5de5',
  mint: '#2ec4b6',
  gold: '#f7c948',
  wild: '#f0c9b7'
};

// Mascots for number cards per color
const COLOR_MASCOT = {
  rose: '🐰', // Bunny
  plum: '🐻', // Sleepy bear
  mint: '🐲', // Little dragon
  gold: '🐶', // Shiba Inu
  wild: '🦊'  // Galaxy fox
};

// Illustrations for action & wild cards
const ACTION_MASCOT = {
  skip: '😴',    // Sleeping puppy (Skip)
  reverse: '🦦', // Twin otters (Reverse)
  draw2: '🎁',   // Surprise hamsters gift box (+2)
  wild: '🦊',    // Galaxy fox (Wild)
  draw4: '🎉'    // Party animal gang (+4)
};

const VALUE_LABEL = {
  skip: '⊘',
  reverse: '⇄',
  draw2: '+2',
  wild: 'WILD',
  draw4: '+4'
};

const COLOR_NAME = { rose: 'Merah', plum: 'Ungu', mint: 'Hijau', gold: 'Kuning' };
