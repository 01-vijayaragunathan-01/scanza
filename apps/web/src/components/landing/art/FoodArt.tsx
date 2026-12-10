/**
 * Illustrative SVGs for the hero (RENZA Prompt 13: "illustrative SVGs" instead of photos).
 * Decorative only: every one is aria-hidden. Sized by the parent via className.
 */
type ArtProps = { className?: string };

const svg = (className?: string) => ({
  className,
  'aria-hidden': true as const,
  focusable: 'false' as const,
  xmlns: 'http://www.w3.org/2000/svg',
});

/** Masala dosa on a plate with coconut and tomato chutney. */
export function DosaPlate({ className }: ArtProps) {
  return (
    <svg viewBox="0 0 160 160" {...svg(className)}>
      <ellipse cx="80" cy="86" rx="72" ry="66" fill="#0f172a" opacity=".08" />
      <circle cx="80" cy="80" r="70" fill="#fff" />
      <circle cx="80" cy="80" r="70" fill="none" stroke="#a5f3fc" strokeWidth="4" />
      <circle cx="80" cy="80" r="56" fill="#f8fafc" />
      <path d="M28 92 C40 52 104 34 134 56 L118 76 C96 66 62 74 40 102 Z" fill="#f59e0b" />
      <path d="M40 102 C62 74 96 66 118 76 L112 86 C92 80 66 88 48 110 Z" fill="#d97706" />
      <path
        d="M44 88 C60 66 92 54 120 60"
        stroke="#fcd34d"
        strokeWidth="3"
        fill="none"
        strokeLinecap="round"
      />
      <circle cx="58" cy="122" r="13" fill="#ecfccb" stroke="#bef264" strokeWidth="2" />
      <circle cx="56" cy="120" r="2" fill="#65a30d" />
      <circle cx="61" cy="125" r="1.6" fill="#65a30d" />
      <circle cx="94" cy="124" r="12" fill="#fecaca" stroke="#f87171" strokeWidth="2" />
      <circle cx="94" cy="124" r="6" fill="#ef4444" opacity=".7" />
    </svg>
  );
}

/** South Indian filter coffee: steel tumbler in its dabara. */
export function FilterCoffee({ className }: ArtProps) {
  return (
    <svg viewBox="0 0 140 160" {...svg(className)}>
      <defs>
        <linearGradient id="steel" x1="0" x2="1">
          <stop offset="0" stopColor="#94a3b8" />
          <stop offset=".45" stopColor="#f1f5f9" />
          <stop offset="1" stopColor="#64748b" />
        </linearGradient>
      </defs>
      <ellipse cx="70" cy="146" rx="58" ry="10" fill="#0f172a" opacity=".08" />
      <path d="M14 112 h112 l-10 30 h-92 z" fill="url(#steel)" />
      <ellipse cx="70" cy="112" rx="56" ry="10" fill="#cbd5e1" />
      <path d="M36 34 h68 l-8 82 h-52 z" fill="url(#steel)" />
      <ellipse cx="70" cy="34" rx="34" ry="8" fill="#e2e8f0" />
      <ellipse cx="70" cy="35" rx="29" ry="6" fill="#d6b48a" />
      <ellipse cx="66" cy="34" rx="12" ry="2.5" fill="#f5e6d3" />
      <path
        d="M58 22 c-6 -8 6 -12 0 -20 M74 22 c-6 -8 6 -12 0 -20"
        stroke="#a5f3fc"
        strokeWidth="3"
        fill="none"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Phone showing a table QR code. */
export function QrPhone({ className }: ArtProps) {
  const cells = [
    [0, 0],
    [1, 0],
    [3, 0],
    [5, 1],
    [2, 2],
    [4, 2],
    [0, 3],
    [3, 3],
    [5, 3],
    [1, 4],
    [2, 4],
    [4, 5],
    [5, 5],
    [0, 5],
    [3, 5],
  ];
  return (
    <svg viewBox="0 0 120 180" {...svg(className)}>
      <rect x="8" y="10" width="104" height="166" rx="20" fill="#0f172a" opacity=".1" />
      <rect x="6" y="4" width="104" height="166" rx="20" fill="#0f172a" />
      <rect x="13" y="16" width="90" height="144" rx="12" fill="#fff" />
      <rect x="44" y="9" width="28" height="4" rx="2" fill="#334155" />
      <rect x="22" y="30" width="72" height="72" rx="8" fill="#ecfeff" />
      {[
        [28, 36],
        [70, 36],
        [28, 78],
      ].map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <rect x={x} y={y} width="18" height="18" rx="3" fill="#0e7490" />
          <rect x={x! + 4} y={y! + 4} width="10" height="10" rx="2" fill="#ecfeff" />
          <rect x={x! + 6.5} y={y! + 6.5} width="5" height="5" rx="1" fill="#0e7490" />
        </g>
      ))}
      {cells.map(([cx, cy]) => (
        <rect
          key={`${cx}-${cy}`}
          x={50 + cx! * 6}
          y={58 + cy! * 6}
          width="5"
          height="5"
          rx="1"
          fill="#0e7490"
        />
      ))}
      <rect x="30" y="114" width="56" height="10" rx="5" fill="#cffafe" />
      <text
        x="58"
        y="122"
        textAnchor="middle"
        fontSize="8"
        fontWeight="700"
        fill="#155e75"
        fontFamily="system-ui"
      >
        Table 4
      </text>
      <rect x="26" y="134" width="64" height="16" rx="8" fill="#0e7490" />
    </svg>
  );
}

/** Chef's toque. */
export function ChefHat({ className }: ArtProps) {
  return (
    <svg viewBox="0 0 150 140" {...svg(className)}>
      <ellipse cx="75" cy="130" rx="48" ry="8" fill="#0f172a" opacity=".08" />
      <path
        d="M38 84 C14 82 10 48 34 42 C34 18 64 10 76 26 C88 8 122 16 118 42 C142 46 138 84 112 84 Z"
        fill="#fff"
        stroke="#cbd5e1"
        strokeWidth="3"
      />
      <path
        d="M58 40 c4 10 2 24 -2 34 M92 40 c-2 12 0 24 4 34"
        stroke="#e2e8f0"
        strokeWidth="3"
        fill="none"
        strokeLinecap="round"
      />
      <rect
        x="38"
        y="82"
        width="74"
        height="38"
        rx="6"
        fill="#fff"
        stroke="#cbd5e1"
        strokeWidth="3"
      />
      <path d="M40 96 h70" stroke="#a5f3fc" strokeWidth="5" />
    </svg>
  );
}

/** Biryani in a copper handi with a mint leaf. */
export function BiryaniBowl({ className }: ArtProps) {
  const grains = [
    [44, 50],
    [56, 44],
    [70, 48],
    [84, 42],
    [98, 48],
    [110, 52],
    [50, 60],
    [64, 56],
    [78, 58],
    [92, 56],
    [104, 62],
    [60, 66],
    [88, 66],
    [74, 68],
  ];
  return (
    <svg viewBox="0 0 160 130" {...svg(className)}>
      <ellipse cx="80" cy="122" rx="56" ry="7" fill="#0f172a" opacity=".08" />
      <ellipse cx="80" cy="58" rx="64" ry="22" fill="#fde68a" />
      {grains.map(([x, y], i) => (
        <ellipse
          key={i}
          cx={x}
          cy={y}
          rx="5"
          ry="2"
          fill={i % 3 === 0 ? '#f59e0b' : i % 3 === 1 ? '#fff7ed' : '#fbbf24'}
          transform={`rotate(${((i * 37) % 60) - 30} ${x} ${y})`}
        />
      ))}
      <path d="M96 40 c10 -14 26 -10 30 -4 c-8 2 -18 10 -30 4 z" fill="#16a34a" />
      <path d="M98 40 c8 -6 16 -8 26 -5" stroke="#bbf7d0" strokeWidth="1.5" fill="none" />
      <path
        d="M16 60 C18 100 50 118 80 118 C110 118 142 100 144 60 C130 76 30 76 16 60 Z"
        fill="#b45309"
      />
      <path
        d="M26 74 C44 90 116 90 134 74"
        stroke="#f59e0b"
        strokeWidth="3"
        fill="none"
        opacity=".6"
      />
      <ellipse cx="80" cy="60" rx="64" ry="20" fill="none" stroke="#92400e" strokeWidth="4" />
    </svg>
  );
}

/** Cutting chai in a glass. */
export function ChaiGlass({ className }: ArtProps) {
  return (
    <svg viewBox="0 0 110 150" {...svg(className)}>
      <ellipse cx="55" cy="140" rx="34" ry="6" fill="#0f172a" opacity=".08" />
      <path d="M22 40 h66 l-8 96 h-50 z" fill="#ecfeff" stroke="#a5f3fc" strokeWidth="3" />
      <path d="M26 62 h58 l-6 72 h-46 z" fill="#c2804a" />
      <path d="M26 62 h58 l-1 8 h-56 z" fill="#e7b98a" />
      <path d="M30 46 l4 84 M80 46 l-4 84" stroke="#fff" strokeWidth="3" opacity=".7" />
      <path
        d="M42 30 c-6 -8 6 -12 0 -22 M60 30 c-6 -8 6 -12 0 -22"
        stroke="#a5f3fc"
        strokeWidth="3"
        fill="none"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Two samosas with a dip. */
export function Samosas({ className }: ArtProps) {
  return (
    <svg viewBox="0 0 150 120" {...svg(className)}>
      <ellipse cx="75" cy="108" rx="62" ry="9" fill="#0f172a" opacity=".08" />
      <path
        d="M12 98 L52 24 L92 98 Z"
        fill="#f59e0b"
        stroke="#b45309"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path d="M52 24 L40 98" stroke="#d97706" strokeWidth="3" />
      <path
        d="M60 100 L98 34 L138 100 Z"
        fill="#fbbf24"
        stroke="#b45309"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path d="M98 34 L110 100" stroke="#d97706" strokeWidth="3" />
      <circle cx="30" cy="84" r="2" fill="#92400e" />
      <circle cx="116" cy="84" r="2" fill="#92400e" />
      <circle cx="84" cy="88" r="1.8" fill="#92400e" />
    </svg>
  );
}

/** Kitchen order ticket. */
export function OrderTicket({ className }: ArtProps) {
  return (
    <svg viewBox="0 0 120 150" {...svg(className)}>
      <path
        d="M14 10 h92 v124 l-9 -6 l-9 6 l-9 -6 l-9 6 l-9 -6 l-9 6 l-9 -6 l-9 6 l-9 -6 l-9 6 z"
        fill="#fff"
        stroke="#cbd5e1"
        strokeWidth="2"
      />
      <rect x="24" y="22" width="48" height="10" rx="5" fill="#0e7490" />
      <rect x="24" y="44" width="72" height="6" rx="3" fill="#e2e8f0" />
      <rect x="24" y="58" width="56" height="6" rx="3" fill="#e2e8f0" />
      <rect x="24" y="72" width="64" height="6" rx="3" fill="#e2e8f0" />
      <rect x="24" y="96" width="34" height="12" rx="6" fill="#dcfce7" />
      <rect x="62" y="96" width="34" height="12" rx="6" fill="#fef3c7" />
    </svg>
  );
}
