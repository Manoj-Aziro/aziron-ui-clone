import { Outlet } from 'react-router-dom';

import { APP_DESCRIPTION, APP_FEATURES, APP_TITLE } from '@/constants';
import loginLeft from '@/assets/svg/login-left.svg';
import loginRight from '@/assets/svg/login-right.svg';
import { cn } from '@/lib/utils';
import azironGroupedLogo from '@/assets/svg/aziron-logo-animated.svg';

import neuralNetworkBg from '@/assets/svg/neural-network-bg.svg';
import azironLabelDark from '@/assets/svg/aziron-label-dark.svg';
import azironLabelWhite from '@/assets/svg/aziron-label-white.svg';
import { useTheme } from 'next-themes';

export default function LoginLayout() {
  const { theme } = useTheme();

  const logoLabel = theme?.includes('dark') ? azironLabelWhite : azironLabelDark;

  return (
    <div className="relative flex min-h-screen flex-col justify-between overflow-hidden text-foreground transition-colors lg:flex-row">
      {/* Top-left SVG - login-left.svg */}
    <div className="pointer-events-none absolute -left-24 -top-20 hidden select-none lg:block">
      <img
        src={loginLeft}
        alt=""
        aria-hidden="true"
        className="svg-lines w-[520px] max-w-none opacity-80 floating-svg"
        draggable="false"
      />
    </div>

      {/* Bottom-right SVG - login-right.svg */}
      <div className="pointer-events-none absolute -bottom-32 -right-24 hidden select-none lg:block z-0">
        <img
          src={loginRight}
          alt=""
          aria-hidden="true"
          className="w-[520px] max-w-none opacity-60"
          style={{
            filter:
              'brightness(0) saturate(100%) invert(25%) sepia(0%) saturate(0%) hue-rotate(0deg) brightness(100%) contrast(100%)',
          }}
          draggable="false"
        />
      </div>

      {/* Animated SVG Background */}
      {/* <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
        <img
          src={neuralNetworkBg}
          alt=""
          aria-hidden="true"
          className="absolute left-0 top-0"
          draggable="false"
        />
      </div> */}

      {/* Aside - only on large screens, takes 50% width */}
      <aside className="relative z-10 hidden lg:flex lg:w-[65%]" 
      style={{
      background: `url(${neuralNetworkBg})`,
      backgroundPosition: 'center',
    }}>
        {/* <div className="absolute inset-0 top-7 left-7">
          <button
            type="button"
            className={cn(
              'flex w-full items-center gap-3 rounded-none border-0 bg-transparent px-0 text-left text-base font-semibold text-foreground outline-none transition-all duration-300 hover:bg-transparent focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-offset-0 cursor-pointer',
              'justify-left'
            )}
            aria-label="Go to dashboard"
          >
            <img
              src={azironGroupedLogo}
              alt="Aziron logo"
              className={cn('h-16 w-16 transition-all duration-300')}
            />
            <img src={logoLabel} alt="Aziron label" className="h-8 w-24" />
          </button>
        </div> */}
        <div className="relative my-auto w-full max-w-none space-y-6 px-8 py-16 xl:px-12 flex flex-col justify-center items-start max-w-lg pt-[260px]">
          <h2 className="text-4xl font-semibold text-foreground lg:text-4xl">{APP_TITLE}</h2>
          <p className="max-w-xl">{APP_DESCRIPTION}</p>
          <ul className="list-disc px-4 flex flex-col gap-4">
            {APP_FEATURES.map((data, index) => (
              <li key={index}>{data}</li>
            ))}
          </ul>
        </div>
      </aside>

      {/* Main content with higher z-index to ensure form stays above SVGs - full width on mobile, 50% on large screens */}
      <main className="z-20 flex w-full flex-col justify-center px-4 pt-8 pb-6 sm:px-8 lg:w-[35%] lg:px-4 bg-white min-h-[100vh]">
        <div className="w-full relative flex flex-col items-center justify-center">
          {/* Background overlay to ensure form content is clearly separated from SVG background */}
          <div className="absolute inset-0 rounded-lg -z-10 w-full"></div>
          <div className="relative z-10 w-full max-w-lg">
            <Outlet />
          </div>
        </div>
      </main>
    </div>
  );
}
