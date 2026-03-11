import { Outlet } from 'react-router-dom';

import { APP_DESCRIPTION, APP_FEATURES, APP_TITLE } from '@/constants';
import NeuralBackground from '@/components/NeuralBackground';

export default function LoginLayout() {
  return (
    <div className="relative flex min-h-screen flex-col justify-between overflow-hidden text-foreground transition-colors lg:flex-row">
      {/* Aside - only on large screens, takes 60-65% width */}

      {/* Main content with higher z-index to ensure form stays above canvas background */}
      <main className="z-20 flex w-full flex-col justify-center h-screen items-center">
        <div className="absolute inset-0">
          <NeuralBackground />
        </div>
        <div className="relative flex w-full flex-col items-center justify-center px-4  w-full min-h-screen overflow-y-auto">
          <div className="absolute inset-0 -z-10 w-full rounded-lg" />
          <div className="relative z-10 w-full max-w-sm">
            <Outlet />
          </div>
        </div>
      </main>
    </div>
  );
}
