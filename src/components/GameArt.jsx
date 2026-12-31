import { gameArt } from '../lib/art.js';

// Billboard artwork for a game. Hides itself if the image is missing so the
// card's gradient background still looks good.
export default function GameArt({ id, name = '', className = '' }) {
  return (
    <img
      className={`game-art ${className}`}
      src={gameArt(id)}
      alt={name ? `${name} gameplay` : ''}
      loading="lazy"
      draggable="false"
      onError={(event) => {
        event.currentTarget.style.display = 'none';
      }}
    />
  );
}
