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
    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false" className={className}>
      <rect x="0" y="0" width="7" height="7" fill="#f25022" />
      <rect x="9" y="0" width="7" height="7" fill="#7fba00" />
      <rect x="0" y="9" width="7" height="7" fill="#00a4ef" />
      <rect x="9" y="9" width="7" height="7" fill="#ffb900" />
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
    <form className={cn('flex flex-col gap-4', className)} noValidate {...props}>
      <div className="space-y-2">
        <div className="flex flex-col items-center gap-2 text-center">
          <img src={azironLogo} alt="Aziron symbol" className="h-[5rem] w-[5rem]" />
        </div>
        <div className="text-center flex flex-col gap-2">
          <h1 className="text-2xl font-bold text-card-foreground">Login to your account</h1>
          <p className="text-balance text-sm text-muted-foreground">
            Enter your email below to login to your account
          </p>
        </div>
      </div>
      {formError ? (
        <div className="rounded-md border border-destructive bg-destructive/10 p-3 text-sm text-destructive">
          {formError}
        </div>
      ) : null}

      <div className="grid gap-6">
        <div className="grid">
          <div className="grid gap-2">
            <label htmlFor="username" className="text-foreground text-sm">
              Email
            </label>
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
              className="text-foreground"
            />
            {touched.username && errors.username ? (
              <p id="username-error" className="text-xs text-destructive h-3">
                {errors.username}
              </p>
            ) : (
              <p className="h-3"></p>
            )}
          </div>
          <div className="grid gap-2">
            <div className="flex items-center"></div>
            <label htmlFor="password" className="text-foreground text-sm">
              Password
            </label>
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
                className="pr-10 text-foreground"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 hover:text-muted-foreground text-secondary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4 text-muted-foreground" />
                )}
              </button>
            </div>
            {touched.password && errors.password ? (
              <p id="password-error" className="text-xs text-destructive">
                {errors.password}
              </p>
            ) : (
              <p className="h-3"></p>
            )}
          </div>
        </div>
        <Button
          type="submit"
          variant="primary"
          className="w-full"
          disabled={!isValid || isSubmitting}
        >
          {isSubmitting ? 'Logging in…' : 'Login'}
        </Button>
        <div className="relative text-center text-sm after:absolute after:inset-0 after:top-1/2 after:z-0 after:flex after:items-center after:border-t border-muted-foreground">
          <span className="relative z-10 px-2 text-muted-foreground bg-[white]">
            Or continue with
          </span>
        </div>
        <Button variant="outline" className="w-full" type="button" onClick={onSSOLogin}>
          <MicrosoftIcon className="h-4 w-4" />
          Sign in with Microsoft
        </Button>
      </div>
    </form>
  );
}
