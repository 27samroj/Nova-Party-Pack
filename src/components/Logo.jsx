export default function Logo({ compact = false, light = false }) {
  return (
    <div
      className={`logo ${compact ? 'logo-compact' : ''} ${light ? 'logo-light' : ''}`}
      aria-label="NOVA PARTY"
    >
      <span className="logo-mark" aria-hidden="true">
        <svg viewBox="0 0 64 64">
          <rect x="4" y="4" width="56" height="56" rx="17" fill="#FF4FA3" stroke="#2B1B5A" strokeWidth="6" />
          <path
            d="M32 12l5.8 13L51 30l-13.2 5L32 48l-5.8-13L19 30l13.2-5z"
            fill="#FFE14D"
            stroke="#2B1B5A"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
          <circle cx="32" cy="30" r="4.4" fill="#35E0F5" stroke="#2B1B5A" strokeWidth="2.5" />
        </svg>
      </span>
      <div className="logo-word">
        <span className="logo-nova">NOVA</span>
        {!compact && <span className="logo-party">PARTY</span>}
      </div>
    </div>
  );
}
