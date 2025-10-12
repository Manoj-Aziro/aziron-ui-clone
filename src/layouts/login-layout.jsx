import { Outlet } from 'react-router-dom';

import { APP_DESCRIPTION, APP_NAME } from '@/constants';
import { ThemeToggle } from '@/components/theme-toggle';
import azironGroupedLogo from '@/assets/svg/azironGroupedLogo.svg';
import loginLeft from '@/assets/svg/login-left.svg';
import loginRight from '@/assets/svg/login-right.svg';

export default function LoginLayout() {
  return (
    <div className="relative flex min-h-screen flex-col justify-between overflow-hidden bg-white text-foreground transition-colors dark:bg-black lg:flex-row">
      {/* Top-left SVG - login-left.svg */}
      <div className="pointer-events-none absolute -left-24 -top-20 hidden select-none lg:block">
        <img
          src={loginLeft}
          alt=""
          aria-hidden="true"
          className="w-[520px] max-w-none opacity-80"
          style={{ filter: 'brightness(0) saturate(100%) invert(25%) sepia(0%) saturate(0%) hue-rotate(0deg) brightness(100%) contrast(100%)' }}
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
          style={{ filter: 'brightness(0) saturate(100%) invert(25%) sepia(0%) saturate(0%) hue-rotate(0deg) brightness(100%) contrast(100%)' }}
          draggable="false"
        />
      </div>

      {/* Theme toggle with higher z-index */}
      <div className="absolute right-6 top-6 z-30">
        <ThemeToggle />
      </div>

      {/* Aside - only on large screens, takes 50% width */}
      <aside className="relative z-10 hidden lg:flex lg:w-1/2">
        <div className="absolute inset-0" />
        <div className="relative my-auto w-full max-w-none space-y-6 px-8 py-16 text-muted-foreground xl:px-12 flex flex-col justify-center items-center">
          <h2 className="text-3xl font-semibold text-foreground lg:text-4xl max-w-md">
            Flexible AI automation for tech teams.
          </h2>
          <p className="max-w-md">{APP_DESCRIPTION}</p>
        </div>
      </aside>
      
      {/* Main content with higher z-index to ensure form stays above SVGs - full width on mobile, 50% on large screens */}
      <main className="z-20 flex w-full flex-col justify-center px-4 py-16 sm:px-8 lg:w-1/2 lg:px-12">
        <div className="w-full space-y-8 relative pb-10 flex flex-col items-center justify-center">
          {/* Background overlay to ensure form content is clearly separated from SVG background */}
          <div className="absolute inset-0 bg-white/95 dark:bg-black/95 rounded-lg -z-10 w-full"></div>
          <header className="flex items-center justify-center lg:justify-start relative z-10 max-w-lg">
            {/* Logo only on mobile */}
            <div className="space-y-2 flex flex-col lg:hidden">
              <img src={azironGroupedLogo} alt={`${APP_NAME} logo`} className="h-8" />
            </div>
          </header>
          <div className="relative z-10 w-full max-w-lg">
            <Outlet />
          </div>
        </div>
      </main>
    </div>

  );
}
