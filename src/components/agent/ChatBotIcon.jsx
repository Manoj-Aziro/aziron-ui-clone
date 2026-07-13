export function ChatBotIcon({ className }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none" className={className}>
      <style>{`
        @keyframes bot-enter {
          0% {
            opacity: 0;
            transform: scale(0.8);
          }
          60% {
            transform: scale(1.05);
          }
          100% {
            opacity: 1;
            transform: scale(1);
          }
        }

        @keyframes bot-float {
          0%,100% { transform: translateY(0px); }
          50% { transform: translateY(-4px); }
        }

        @keyframes blink {
          0%,92%,100% { transform: scaleY(1); }
          95% { transform: scaleY(0.1); }
        }

        @keyframes antenna-wave {
          0%,100% { transform: rotate(0deg); }
          25% { transform: rotate(-8deg); }
          75% { transform: rotate(8deg); }
        }

        @keyframes smile {
          0%,100% { width:20px; x:22px; }
          50% { width:24px; x:20px; }
        }

        @keyframes bubble {
          0% {
            opacity: 0;
            transform: translateY(10px);
          }
          20% {
            opacity: 1;
          }
          100% {
            opacity: 0;
            transform: translateY(-10px);
          }
        }

        .bot-root {
          animation:
            bot-enter .8s ease-out,
            bot-float 3s ease-in-out infinite;
          transform-origin: center;
        }

        .eye {
          transform-box: fill-box;
          transform-origin: center;
          animation: blink 4s infinite;
        }

        .eye-r {
          animation-delay: .1s;
        }

        .antenna {
          transform-origin: 32px 14px;
          animation: antenna-wave 2s ease-in-out infinite;
        }

        .mouth {
          animation: smile 2.5s ease-in-out infinite;
        }

        .bubble {
          animation: bubble 2.5s ease-in-out infinite;
        }

        .bubble-2 {
          animation-delay: 1.2s;
        }
      `}</style>

      <g className="bot-root">
        {/* floating chat bubbles */}
        <circle className="bubble" cx="52" cy="10" r="3" fill="currentColor" opacity=".4" />
        <circle
          className="bubble bubble-2"
          cx="58"
          cy="18"
          r="2"
          fill="currentColor"
          opacity=".3"
        />

        {/* antenna */}
        <g className="antenna">
          <line
            x1="32"
            y1="6"
            x2="32"
            y2="14"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="32" cy="4" r="3" fill="currentColor" />
        </g>

        {/* head */}
        <rect x="10" y="14" width="44" height="32" rx="8" fill="currentColor" opacity="0.15" />
        <rect x="10" y="14" width="44" height="32" rx="8" stroke="currentColor" strokeWidth="2" />

        {/* eyes */}
        <g className="eye">
          <rect x="19" y="25" width="8" height="8" rx="2" fill="currentColor" />
        </g>

        <g className="eye eye-r">
          <rect x="37" y="25" width="8" height="8" rx="2" fill="currentColor" />
        </g>

        {/* animated smile */}
        <rect
          className="mouth"
          x="22"
          y="37"
          width="20"
          height="4"
          rx="2"
          fill="currentColor"
          opacity="0.8"
        />

        {/* ears */}
        <rect x="6" y="24" width="4" height="10" rx="2" fill="currentColor" opacity="0.5" />
        <rect x="54" y="24" width="4" height="10" rx="2" fill="currentColor" opacity="0.5" />

        {/* body */}
        <rect x="18" y="48" width="28" height="12" rx="4" fill="currentColor" opacity="0.15" />
        <rect x="18" y="48" width="28" height="12" rx="4" stroke="currentColor" strokeWidth="2" />

        <circle cx="27" cy="54" r="2" fill="currentColor" opacity="0.6" />
        <circle cx="37" cy="54" r="2" fill="currentColor" opacity="0.6" />
      </g>
    </svg>
  );
}
