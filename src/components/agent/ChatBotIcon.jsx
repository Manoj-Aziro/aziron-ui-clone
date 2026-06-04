export function ChatBotIcon({ className }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none" className={className}>
      <style>{`
        @keyframes aziron-blink {
          0%, 90%, 100% { transform: scaleY(1); }
          95% { transform: scaleY(0.1); }
        }
        @keyframes aziron-pulse {
          0%, 100% { opacity: 1; r: 3; }
          50% { opacity: 0.5; r: 4; }
        }
        .aziron-eye { transform-box: fill-box; transform-origin: center; animation: aziron-blink 3s ease-in-out infinite; }
        .aziron-eye-r { animation-delay: 0.08s; }
        .aziron-dot { animation: aziron-pulse 2s ease-in-out infinite; }
      `}</style>
      <line x1="32" y1="6" x2="32" y2="14" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
      <circle className="aziron-dot" cx="32" cy="4" r="3" fill="currentColor"/>
      <rect x="10" y="14" width="44" height="32" rx="8" fill="currentColor" opacity="0.15"/>
      <rect x="10" y="14" width="44" height="32" rx="8" stroke="currentColor" strokeWidth="2"/>
      <g className="aziron-eye"><rect x="19" y="25" width="8" height="8" rx="2" fill="currentColor"/></g>
      <g className="aziron-eye aziron-eye-r"><rect x="37" y="25" width="8" height="8" rx="2" fill="currentColor"/></g>
      <rect x="22" y="37" width="20" height="4" rx="2" fill="currentColor" opacity="0.7"/>
      <rect x="6" y="24" width="4" height="10" rx="2" fill="currentColor" opacity="0.5"/>
      <rect x="54" y="24" width="4" height="10" rx="2" fill="currentColor" opacity="0.5"/>
      <rect x="18" y="48" width="28" height="12" rx="4" fill="currentColor" opacity="0.15"/>
      <rect x="18" y="48" width="28" height="12" rx="4" stroke="currentColor" strokeWidth="2"/>
      <circle cx="27" cy="54" r="2" fill="currentColor" opacity="0.6"/>
      <circle cx="37" cy="54" r="2" fill="currentColor" opacity="0.6"/>
    </svg>
  );
}
