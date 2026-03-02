import { useState } from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Eye, EyeOff } from 'lucide-react';

import azironLogo from '@/assets/svg/aziron-logo-animated.svg';
import azironLabelWhite from '@/assets/svg/aziron-label-white.svg';
import azironLabelDark from '@/assets/svg/aziron-label-dark.svg';
import { useTheme } from 'next-themes';

function MicrosoftIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" className={className}>
      <rect x="3" y="3" width="8" height="8" fill="#f25022" />
      <rect x="13" y="3" width="8" height="8" fill="#7fba00" />
      <rect x="3" y="13" width="8" height="8" fill="#00a4ef" />
      <rect x="13" y="13" width="8" height="8" fill="#ffb900" />
    </svg>
  );
}

export function LoginForm({
  className,
  values,
  errors,
  touched,
  formError,
  isSubmitting = false,
  isValid = false,
  onChange,
  onBlur,
  onSSOLogin,
  ...props
}) {
  const { resolvedTheme } = useTheme();
  const azironName = resolvedTheme?.includes('dark') ? azironLabelWhite : azironLabelDark;
  const [showPassword, setShowPassword] = useState(false);

  return (
    <form
      className={cn('flex flex-col gap-6 px-4 sm:px-8 md:px-14', className)}
      noValidate
      {...props}
    >
      <div className="space-y-12">
        <div className="flex flex-col items-center gap-2 text-center">
          <img src={azironLogo} alt="Aziron symbol" className="h-[4rem] w-[4rem]" />

          <img src={azironName} alt="Aziron Name" className="h-[1.25rem] w-auto" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">Welcome back</h1>
          <p className="text-balance text-sm text-muted-foreground">
            Sign in to your existing account
          </p>
        </div>
      </div>
      {formError ? (
        <div className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          {formError}
        </div>
      ) : null}

      <div className="grid gap-6">
        <div className="grid gap-2">
          <Input
            id="username"
            name="username"
            value={values.username}
            onChange={onChange}
            onBlur={onBlur}
            autoComplete="username"
            placeholder="Enter your username"
            aria-invalid={Boolean(touched.username && errors.username)}
            aria-describedby="username-error"
          />
          {touched.username && errors.username ? (
            <p id="username-error" className="text-sm text-destructive">
              {errors.username}
            </p>
          ) : null}
        </div>
        <div className="grid gap-2">
          <div className="flex items-center"></div>
          <div className="relative">
            <Input
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              value={values.password}
              onChange={onChange}
              onBlur={onBlur}
              autoComplete="current-password"
              placeholder="••••••"
              aria-invalid={Boolean(touched.password && errors.password)}
              aria-describedby="password-error"
              className="pr-10"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {touched.password && errors.password ? (
            <p id="password-error" className="text-sm text-destructive">
              {errors.password}
            </p>
          ) : null}
        </div>
        <Button
          type="submit"
          variant="primary"
          className="w-full"
          disabled={!isValid || isSubmitting}
        >
          {isSubmitting ? 'Logging in…' : 'Login'}
        </Button>
        <div className="relative text-center text-sm after:absolute after:inset-0 after:top-1/2 after:z-0 after:flex after:items-center after:border-t after:border-border">
          <span className="relative z-10 bg-background px-2 text-muted-foreground">
            Or continue with
          </span>
        </div>
        <Button variant="outline" className="w-full" type="button" onClick={onSSOLogin}>
          <MicrosoftIcon className="mr-2 h-4 w-4" />
          Sign in with Microsoft
        </Button>
      </div>
      <a href="#" className="ml-auto text-sm underline-offset-4 hover:underline">
        Forgot your password?
      </a>
    </form>
  );
}
