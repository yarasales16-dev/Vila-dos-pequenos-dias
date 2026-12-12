/** Ilustrações da cafeteria: janela com luz suave, xícara com vapor e a mesa. */

export function CupArt({ steam = true }: { steam?: boolean }) {
  return (
    <svg viewBox="0 0 120 100" className="cup-art" aria-hidden="true">
      {steam && (
        <g className="cup-steam">
          <path d="M48 34 C 42 24 54 18 48 6" />
          <path d="M60 32 C 66 22 54 14 60 2" />
          <path d="M72 34 C 66 24 78 18 72 8" />
        </g>
      )}
      <ellipse cx="60" cy="88" rx="44" ry="8" className="c-saucer" />
      <path d="M30 42 H90 V58 C 90 78 76 86 60 86 C 44 86 30 78 30 58 Z" className="c-cup" />
      <path d="M90 50 C 106 50 106 72 88 70" className="c-handle" fill="none" strokeWidth="6" />
      <ellipse cx="60" cy="42" rx="30" ry="6" className="c-coffee" />
      <path d="M38 60 C 40 70 46 76 54 78" className="c-shine" fill="none" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function CafeScene({ night }: { night: boolean }) {
  return (
    <svg viewBox="0 0 640 200" className={`cafe-scene${night ? ' cafe-scene--night' : ''}`} aria-hidden="true">
      <defs>
        <radialGradient id="cafe-light" cx="0.5" cy="0.4" r="0.6">
          <stop offset="0" className="cs-light-stop" stopOpacity="0.85" />
          <stop offset="1" className="cs-light-stop" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="-2000" width="4640" height="200" className="cs-wall" />
      {/* janela */}
      <circle cx="430" cy="90" r="120" fill="url(#cafe-light)" className="cs-glow" />
      <path d="M360 160 V70 a70 70 0 0 1 140 0 V160 Z" className="cs-sky" />
      <path d="M360 130 C 400 112 450 120 500 108 V160 H360 Z" className="cs-hill" />
      <path d="M360 146 C 400 136 460 142 500 134 V160 H360 Z" className="cs-hill-2" />
      <circle cx="468" cy="62" r="12" className={night ? 'cs-moon' : 'cs-sun'} />
      <path d="M360 160 V70 a70 70 0 0 1 140 0 V160 Z" className="cs-frame" fill="none" />
      <path d="M430 0 V160 M360 100 H500" className="cs-frame-thin" />
      <rect x="350" y="158" width="160" height="10" rx="3" className="cs-wood" />
      {/* plantinha no parapeito */}
      <path d="M476 158 h20 l-3 -16 h-14 Z" className="cs-pot" />
      <g className="cs-sway">
        <ellipse cx="480" cy="134" rx="6" ry="12" transform="rotate(-25 480 134)" className="cs-leaf" />
        <ellipse cx="492" cy="132" rx="6" ry="13" transform="rotate(20 492 132)" className="cs-leaf-2" />
        <ellipse cx="486" cy="128" rx="5" ry="12" className="cs-leaf" />
      </g>
      {/* prateleira com potes */}
      <rect x="40" y="56" width="200" height="8" rx="3" className="cs-wood" />
      <rect x="56" y="30" width="26" height="26" rx="5" className="cs-jar" />
      <rect x="60" y="24" width="18" height="8" rx="2" className="cs-wood-dark" />
      <rect x="92" y="36" width="22" height="20" rx="4" className="cs-jar-2" />
      <path d="M130 56 h28 l-3 -20 h-22 Z" className="cs-pot" />
      <path d="M144 36 C 136 24 130 30 126 20 M144 36 C 152 24 160 28 164 18" className="cs-leaf-stroke" fill="none" strokeWidth="3" />
      <rect x="180" y="26" width="12" height="30" rx="2" className="cs-book" />
      <rect x="194" y="30" width="10" height="26" rx="2" className="cs-book-2" />
      <rect x="206" y="22" width="12" height="34" rx="2" className="cs-book-3" />
      {/* mesa */}
      <rect x="-2000" y="168" width="4640" height="32" className="cs-table" />
      <rect x="-2000" y="166" width="4640" height="6" className="cs-wood-dark" />
      <g transform="translate(150 112) scale(0.62)">
        <CupArt />
      </g>
      <rect x="250" y="150" width="70" height="14" rx="3" className="cs-book-2" />
      <rect x="256" y="140" width="62" height="12" rx="3" className="cs-book" />
    </svg>
  );
}
