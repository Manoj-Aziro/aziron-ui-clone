import { Outlet } from 'react-router-dom';

import { APP_DESCRIPTION, APP_FEATURES, APP_TITLE } from '@/constants';
import NeuralBackground from '@/components/NeuralBackground';

export default function LoginLayout() {
  return (
    <div className="relative flex min-h-screen flex-col justify-between overflow-hidden text-foreground transition-colors lg:flex-row">
      {/* Aside - only on large screens, takes 60-65% width */}
      <aside className="relative hidden lg:flex lg:w-[60%] xl:w-[65%]">
        <div className="absolute inset-0">
          <NeuralBackground />
        </div>
        <div className="relative z-10 my-auto flex w-full max-w-none flex-col items-start justify-center space-y-6 px-8 py-16 pt-[260px] text-white xl:px-12">
          <h2 className="text-4xl font-semibold lg:text-4xl">{APP_TITLE}</h2>
          <p className="max-w-xl text-white/85">{APP_DESCRIPTION}</p>
          <ul className="flex list-disc flex-col gap-4 px-4 text-white/80">
            {APP_FEATURES.map((data, index) => (
              <li key={index}>{data}</li>
            ))}
          </ul>
        </div>
      </aside>

      {/* Main content with higher z-index to ensure form stays above canvas background */}
      <main className="z-20 flex w-full flex-col justify-center bg-white lg:w-[40%] xl:w-[35%]">
        <div className="relative flex w-full flex-col items-center justify-center">
          <div className="absolute inset-0 -z-10 w-full rounded-lg" />
          <div className="relative z-10 w-full max-w-sm">
            <Outlet />
          </div>
        </div>
      </main>
    </div>
  );
}
