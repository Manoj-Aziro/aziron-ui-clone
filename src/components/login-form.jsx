import { useState } from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Eye, EyeOff } from 'lucide-react';

import azironLogo from '@/assets/svg/aziron-logo-animated.svg';
import azironLabelWhite from '@/assets/svg/aziron-label-white.svg';
import azironLabelDark from '@/assets/svg/aziron-label-dark.svg';
import { useTheme } from 'next-themes';
import { TeamSwitcher } from './team-switcher';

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
  const azironName = azironLabelWhite;

  const [showPassword, setShowPassword] = useState(false);

  return (
    <div className={cn('flex flex-col gap-2 w-full', className)} {...props}>
      <TeamSwitcher azironName={azironName} />
      <Card className="bg-white hover:bg-white text-black px-2 py-4 rounded-2xl w-full max-w-lg md:max-w-3xl lg:max-w-4xl xl:max-w-5xl mx-auto">
        <CardHeader className="text-center space-y-4">
          {/* <div className="flex flex-col items-center gap-2">
            <img src={azironLogo} alt="Aziron symbol" className="h-[5rem] w-[5rem]" />
            <img src={azironName} alt="Aziron name" className="h-6" />
          </div> */}

          <div className="space-y-2">
            <CardTitle className="text-2xl">Sign in to Aziron</CardTitle>
            <CardDescription className="text-[gray] text-sm">
              Sign in to continue to your workspace
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent>
          <form className="flex flex-col gap-4" noValidate>
            {formError ? (
              <div className="rounded-md border border-destructive bg-destructive/10 p-3 text-sm text-destructive">
                {formError}
              </div>
            ) : null}

            <div className="grid gap-2">
              {/* Email */}
              <div className="grid gap-2">
                <label htmlFor="username" className="text-sm">
                  Email
                </label>

                <Input
                  id="username"
                  name="username"
                  value={values.username}
                  onChange={onChange}
                  onBlur={onBlur}
                  autoComplete="username"
                  placeholder="Enter your email"
                  aria-invalid={Boolean(touched.username && errors.username)}
                  aria-describedby="username-error"
                  className="border-[#CBD5E1] focus-visible:ring-2 focus-visible:ring-[#CBD5E1]"
                />

                {touched.username && errors.username ? (
                  <p id="username-error" className="h-3 text-xs text-destructive">
                    {errors.username}
                  </p>
                ) : (
                  <p className="h-3"></p>
                )}
              </div>

              {/* Password */}
              <div className="grid gap-2">
                <div className="flex items-center">
                  <label htmlFor="password" className="text-sm">
                    Password
                  </label>
                </div>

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
                    className="border-[#CBD5E1] focus-visible:ring-2 focus-visible:ring-[#CBD5E1] pr-10"
                  />

                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-[grey] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {!showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4 text-[grey]" />
                    )}
                  </button>
                </div>

                {touched.password && errors.password ? (
                  <p id="password-error" className="h-3 text-xs text-destructive">
                    {errors.password}
                  </p>
                ) : (
                  <p className="h-3"></p>
                )}
              </div>
            </div>

            {/* Login button */}
            <Button
              type="submit"
              variant="primary"
              className="w-full"
              disabled={!isValid || isSubmitting}
            >
              {isSubmitting ? 'Logging in…' : 'Login'}
            </Button>

            {/* Divider */}
            <div className="relative text-center text-sm">
              <span className="relative z-10 bg-white px-2 text-muted-foreground">
                Or continue with
              </span>
              <div className="absolute inset-0 top-1/2 border-t border-muted-foreground" />
            </div>

            {/* Microsoft SSO */}
            <Button
              variant="outline"
              className="w-full hover:text-white hover:border-primary bg-[white]  border-[#CBD5E1]"
              type="button"
              onClick={onSSOLogin}
            >
              <MicrosoftIcon className="mr-2 h-4 w-4" />
              Sign in with Microsoft
            </Button>
          </form>
        </CardContent>
      </Card>
      <p className='text-white text-xs mx-auto'>© 2026 Aziro, All Rights Reserved.</p>
    </div>
  );
}
