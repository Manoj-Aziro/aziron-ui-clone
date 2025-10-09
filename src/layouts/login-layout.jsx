import { Outlet } from 'react-router-dom';

import { APP_DESCRIPTION, APP_NAME } from '@/constants';
import { ThemeToggle } from '@/components/theme-toggle';
import azironGroupedLogo from '@/assets/svg/azironGroupedLogo.svg';

import laptopImage from '../assets/jpg/laptopImage.jpg';

export default function LoginLayout() {
  return (
    <div className="relative min-h-screen bg-background flex flex-col justify-between lg:flex-row overflow-hidden">
      {/* Mirrored Laptop Image - only on large screens */}
      <img
        src={laptopImage}
        alt="Laptop background"
        className="pointer-events-none absolute bottom-0 left-0 hidden lg:block lg:h-1/2 xl:h-2/5 w-auto opacity-70 scale-x-[-1] z-0"
      />
      {/* Aside - only on large screens, with responsive margin/width */}
      <aside className="relative hidden lg:flex lg:w-[480px] xl:w-[560px] lg:ml-32 xl:ml-40 z-10">
        <div className="absolute inset-0" />
        <div className="relative my-auto w-full space-y-6 px-8 xl:px-12 py-16 text-muted-foreground break-normal max-w-none">
          <h2 className="text-3xl font-semibold text-foreground">
            Flexible AI automation for tech teams.
          </h2>
          <p>{APP_DESCRIPTION}</p>
        </div>
      </aside>
      {/* Main content always fills all available space, responsive padding */}
      <main className="flex flex-col justify-center px-4 sm:px-8 lg:px-12 py-12 w-full lg:w-[40%] lg:order-1">
        <div className="mx-auto w-full max-w-md space-y-8 z-10">
          <header className="flex items-center justify-center">
            {/* Logo only on mobile */}
            <div className="space-y-2 flex flex-col lg:hidden">
              <img src={azironGroupedLogo} alt={`${APP_NAME} logo`} className="h-8" />
            </div>
          </header>
          <Outlet />
        </div>
      </main>
    </div>

  );
}
