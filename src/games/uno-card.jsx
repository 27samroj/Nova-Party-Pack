// Shared UNO card pieces for the phone view (UnoGame.jsx) and the big-screen
// host view (UnoHost.jsx). Styling lives in uno.css.

export const COLOR_KEYS = ['red', 'yellow', 'green', 'blue'];

export const COLOR_META = {
  red: { label: 'Red', short: 'R', hex: '#EF3E5B' },
  yellow: { label: 'Yellow', short: 'Y', hex: '#FFC83D' },
  green: { label: 'Green', short: 'G', hex: '#2FB36A' },
  blue: { label: 'Blue', short: 'B', hex: '#3FA9FF' },
};

export const WILD_META = { label: 'Wild', short: 'W', hex: '#6C4CF1' };

const KIND_NAME = {
  skip: 'Skip',
  reverse: 'Reverse',
  draw2: 'Draw Two',
  wild: 'Wild',
  wild4: 'Wild Draw Four',
};

export function colorMeta(color) {
  return COLOR_META[color] || WILD_META;
}

export function cardLabel(card) {
  if (!card) return 'Card';
  const kind = card.kind || 'number';
  if (kind === 'number') return `${colorMeta(card.color).label} ${card.value}`;
  if (kind === 'wild' || kind === 'wild4') return KIND_NAME[kind] || 'Wild';
  return `${colorMeta(card.color).label} ${KIND_NAME[kind] || 'Card'}`;
}

export function cardCorner(card) {
  if (!card) return '';
  switch (card.kind) {
    case 'number':
      return String(card.value ?? '');
    case 'skip':
      return '⊘';
    case 'reverse':
      return '⇄';
    case 'draw2':
      return '+2';
    case 'wild':
      return 'W';
    case 'wild4':
      return '+4';
    default:
      return '?';
  }
}

export function UnoCard({ card, size = 'md', extraClass = '', index = 0 }) {
  if (!card) {
    return (
      <span className={`uno-card uno-card-empty uno-card-${size} ${extraClass}`.trim()} aria-hidden="true">
        <span className="uno-card-empty-mark">?</span>
      </span>
    );
  }
  const kind = card.kind || 'number';
  const palette = COLOR_KEYS.includes(card.color) ? card.color : 'wild';
  const label = cardCorner(card);
  return (
    <span
      className={`uno-card uno-c-${palette} kind-${kind} uno-card-${size} ${extraClass}`.trim()}
      style={{ '--i': index }}
      aria-hidden="true"
    >
      <span className="uno-card-corner uno-card-corner-tl">{label}</span>
      <span className="uno-card-oval">
        <span className="uno-card-big">{label}</span>
      </span>
      <span className="uno-card-corner uno-card-corner-br">{label}</span>
    </span>
  );
}

export function UnoBack({ size = 'md', extraClass = '' }) {
  return (
    <span className={`uno-back uno-back-${size} ${extraClass}`.trim()} aria-hidden="true">
      <span className="uno-back-logo">UNO</span>
    </span>
  );
}

export function MiniBacks({ n = 2 }) {
  const count = Math.max(1, Math.min(3, n));
  return (
    <span className="uno-mini-backs" aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => (
        <i key={i} />
      ))}
    </span>
  );
}
