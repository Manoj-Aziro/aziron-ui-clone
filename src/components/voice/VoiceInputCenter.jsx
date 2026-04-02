const WAVE_KF = `
  @keyframes drift {
    from { transform: translateX(0); }
    to { transform: translateX(-120px); }
  }
  @keyframes pulse {
    0%, 100% { transform: scaleY(1); }
    50% { transform: scaleY(1.3); }
  }
`;

const VOICE_COLOR = {
  connecting: '#c4b5fd',
  listening: '#a78bfa',
  sending: '#93c5fd',
  speaking: '#c4b5fd',
  error: '#f87171',
};

export default function VoiceInputCenter({ state }) {
  const color = VOICE_COLOR[state] || '#c4b5fd';
  const active = state === 'listening' || state === 'speaking' || state === 'sending';
  const baseOpacity = active ? 0.88 : 0.45;

  const gradientId = `voice-wave-gradient-${state}`;
  const filterId = `${gradientId}-blur`;

  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        height: 40,
        overflow: 'hidden',
        opacity: baseOpacity,
      }}
    >
      <style>{WAVE_KF}</style>
      <svg
        width="200%"
        height="40"
        viewBox="0 0 240 80"
        preserveAspectRatio="none"
        style={{ overflow: 'visible' }}
      >
        <defs>
          <linearGradient id={gradientId} x1="0%" y1="50%" x2="100%" y2="50%">
            <stop offset="0%" stopColor="#7dd3fc" stopOpacity="0.2" />
            <stop offset="25%" stopColor="#93c5fd" stopOpacity="0.5" />
            <stop offset="50%" stopColor={color} stopOpacity="1" />
            <stop offset="75%" stopColor="#5eead4" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#d9f99d" stopOpacity="0.2" />
          </linearGradient>
          <filter id={filterId}>
            <feGaussianBlur stdDeviation="2.5" />
          </filter>
        </defs>

        <path
          className="wave1"
          d="M0 40 C 14 28, 28 52, 42 40 C 56 24, 72 58, 88 40 C 100 10, 112 74, 120 40 C 128 6, 142 78, 154 40 C 168 18, 184 60, 198 40 C 212 26, 226 50, 240 40"
          fill="none"
          stroke={`url(#${gradientId})`}
          strokeWidth="3"
          filter={`url(#${filterId})`}
          style={{
            transformOrigin: 'center',
            animation: active
              ? 'drift 5.6s linear infinite, pulse 1.8s ease-in-out infinite'
              : 'none',
          }}
        />
        <path
          className="wave2"
          d="M0 40 C 14 46, 28 34, 42 40 C 56 52, 72 28, 88 40 C 102 22, 112 56, 120 40 C 128 18, 140 60, 154 40 C 168 26, 184 54, 198 40 C 212 32, 226 48, 240 40"
          fill="none"
          stroke={`url(#${gradientId})`}
          strokeWidth="2.5"
          opacity="0.6"
          style={{
            transformOrigin: 'center',
            animation: active
              ? 'drift 3.8s linear infinite reverse, pulse 2.3s ease-in-out infinite'
              : 'none',
          }}
        />
        <path
          className="wave3"
          d="M0 40 C 16 36, 28 44, 42 40 C 58 32, 72 48, 88 40 C 102 26, 112 54, 120 40 C 128 24, 140 56, 154 40 C 168 30, 184 50, 198 40 C 214 34, 226 46, 240 40"
          fill="none"
          stroke={`url(#${gradientId})`}
          strokeWidth="2"
          opacity="0.3"
          style={{
            transformOrigin: 'center',
            animation: active
              ? 'drift 6.8s linear infinite, pulse 2.8s ease-in-out infinite'
              : 'none',
          }}
        />
      </svg>
    </div>
  );
}
