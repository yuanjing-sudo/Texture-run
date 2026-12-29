export function TitleLockup() {
  return (
    <div className="flex flex-col items-start select-none">
      <svg
        viewBox="0 0 420 126"
        className="w-[min(86vw,380px)] h-auto drop-shadow-[0_10px_22px_rgba(24,20,38,0.28)]"
        aria-label="TEXTURE RUN"
        role="img"
      >
        <defs>
          <linearGradient id="trGradTop" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fff9f0" />
            <stop offset="100%" stopColor="#ffe1cc" />
          </linearGradient>
          <linearGradient id="trGradRun" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#fde047" />
            <stop offset="55%" stopColor="#ff8a5b" />
            <stop offset="100%" stopColor="#ff4d7d" />
          </linearGradient>
        </defs>
        {/* Tactile extruded shadow layer */}
        <text
          x="6"
          y="60"
          fill="#1f172a"
          fontFamily="Bricolage Grotesque, system-ui, sans-serif"
          fontWeight="800"
          fontSize="60"
          letterSpacing="-1.5"
          transform="translate(0,5)"
        >
          TEXTURE
        </text>
        <text
          x="6"
          y="60"
          fill="url(#trGradTop)"
          stroke="#1f172a"
          strokeWidth="3.5"
          paintOrder="stroke fill"
          fontFamily="Bricolage Grotesque, system-ui, sans-serif"
          fontWeight="800"
          fontSize="60"
          letterSpacing="-1.5"
        >
          TEXTURE
        </text>
        <text
          x="6"
          y="114"
          fill="#1f172a"
          fontFamily="Bricolage Grotesque, system-ui, sans-serif"
          fontWeight="800"
          fontSize="58"
          letterSpacing="3"
          transform="translate(0,5)"
        >
          RUN
        </text>
        <text
          x="6"
          y="114"
          fill="url(#trGradRun)"
          stroke="#1f172a"
          strokeWidth="3.5"
          paintOrder="stroke fill"
          fontFamily="Bricolage Grotesque, system-ui, sans-serif"
          fontWeight="800"
          fontSize="58"
          letterSpacing="3"
        >
          RUN
        </text>
        {/* Tactile ripple rings accent next to RUN */}
        <g transform="translate(172, 92)">
          <ellipse cx="38" cy="4" rx="34" ry="12" fill="none" stroke="#1f172a" strokeWidth="4" opacity="0.35" transform="translate(0,3)" />
          <ellipse cx="38" cy="4" rx="34" ry="12" fill="none" stroke="#fde047" strokeWidth="3.5" />
          <ellipse cx="38" cy="4" rx="20" ry="7" fill="none" stroke="#4be37b" strokeWidth="3.2" />
          <circle cx="38" cy="2" r="5" fill="#7dd3fc" stroke="#1f172a" strokeWidth="2" />
        </g>
      </svg>
      <p className="mt-1 pl-1.5 text-sm sm:text-base font-semibold tracking-wide text-slate-900/90 drop-shadow-[0_1px_0_rgba(255,255,255,0.65)]">
        Feel every step.
      </p>
    </div>
  );
}
