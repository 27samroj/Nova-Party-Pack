const CLOUDS = [
  { cls: 'bg-cloud bg-cloud-a', delay: '0s' },
  { cls: 'bg-cloud bg-cloud-b', delay: '-6s' },
  { cls: 'bg-cloud bg-cloud-c', delay: '-11s' },
  { cls: 'bg-cloud bg-cloud-d', delay: '-3s' },
];

const STARS = [
  { l: 6, t: 8, s: 3, d: 0 },
  { l: 16, t: 16, s: 2, d: 1.2 },
  { l: 27, t: 6, s: 2, d: 2.1 },
  { l: 38, t: 13, s: 3, d: 0.6 },
  { l: 49, t: 5, s: 2, d: 1.8 },
  { l: 58, t: 17, s: 2, d: 2.6 },
  { l: 69, t: 9, s: 3, d: 0.9 },
  { l: 79, t: 14, s: 2, d: 2.2 },
  { l: 88, t: 6, s: 2, d: 1.4 },
  { l: 94, t: 19, s: 3, d: 0.3 },
  { l: 34, t: 24, s: 2, d: 3 },
  { l: 64, t: 26, s: 2, d: 1.1 },
];

const WINDOWS = [
  [8, 22], [12, 17], [18, 26], [24, 14], [27, 28], [33, 20], [38, 12], [41, 24],
  [47, 18], [52, 27], [57, 15], [61, 22], [66, 10], [70, 25], [75, 17], [80, 23],
  [84, 13], [89, 26], [93, 19], [96, 11],
];

export default function Background() {
  return (
    <div className="app-bg" aria-hidden="true">
      <span className="bg-sun" />
      {STARS.map((s, i) => (
        <span
          key={i}
          className="bg-star"
          style={{
            left: `${s.l}%`,
            top: `${s.t}%`,
            width: `${s.s}px`,
            height: `${s.s}px`,
            animationDelay: `${s.d}s`,
          }}
        />
      ))}
      {CLOUDS.map((c) => (
        <span key={c.cls} className={c.cls} style={{ animationDelay: c.delay }}>
          <i />
          <i />
          <i />
          <i />
        </span>
      ))}
      <div className="bg-skyline">
        <svg viewBox="0 0 1440 220" preserveAspectRatio="none">
          <path
            d="M0 220V150h48l10-46 14 46h40v-70l26-22 26 22v70h44v-98h56v98h38v-58l20-18 20 18v58h52v-110h60v110h44v-74l22-20 22 20v74h50v-90h64v90h38v-52l18-16 18 16v52h52v-102h58v102h42v-66l24-22 24 22v66h48v-84h60v84h40v-52h20v-16h20v-28h18v96h42v-58h26v-34h22v92H0z"
            fill="rgba(46, 18, 86, 0.78)"
          />
          {WINDOWS.map(([x, y], i) => (
            <rect
              key={i}
              x={x * 14.4}
              y={y * 6.4 + 20}
              width="7"
              height="9"
              rx="1.5"
              fill={i % 3 === 0 ? '#FFD25A' : i % 3 === 1 ? '#FF8FC4' : '#8FE9FF'}
              opacity={0.55 + (i % 4) * 0.1}
            />
          ))}
        </svg>
      </div>
    </div>
  );
}
