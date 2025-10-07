import { Outlet } from 'react-router-dom';

import { APP_DESCRIPTION, APP_NAME } from '@/constants';
import { ThemeToggle } from '@/components/theme-toggle';
import azironGroupedLogo from '@/assets/svg/azironGroupedLogo.svg';

export default function LoginLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-background lg:grid lg:grid-cols-2">
      <aside className="relative hidden bg-muted lg:flex">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/20 via-transparent to-primary/40" />
        <div className="relative m-auto max-w-md space-y-6 px-8 py-16 text-muted-foreground">
          <img src={azironGroupedLogo} alt={`${APP_NAME} logo`} className="h-10" />
          <h2 className="text-3xl font-semibold text-foreground">
            Automate everything, from tasks to intelligence
          </h2>
          <p>{APP_DESCRIPTION}</p>
        </div>
      </aside>
      <main className="flex flex-1 flex-col justify-center px-6 py-12 sm:px-12">
        <div className="mx-auto w-full max-w-md space-y-8">
          <header className="flex items-center justify-center">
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
