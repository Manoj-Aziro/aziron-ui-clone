import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import PropTypes from 'prop-types';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Copyright, Eye, EyeOff } from 'lucide-react';
import azironGroupedLogo from '@/assets/gif/aziron-logo.gif';

import azironLabelWhite from '@/assets/svg/aziron-label-white.svg';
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

MicrosoftIcon.propTypes = {
  className: PropTypes.string,
};

export function LoginForm({
  className,
  values,
  errors,
  touched,
  formError,
  isSubmitting = false,
  isValid: _isValid = false,
  onChange,
  onBlur,
  onSSOLogin,
  onSubmit,
  showUrlField = false,
  ...props
}) {
  const { t } = useTranslation('auth');
  const azironName = azironLabelWhite;

  const [showPassword, setShowPassword] = useState(false);
  const currentYear = new Date().getFullYear();

  return (
    <div className={cn('flex flex-col gap-2 ', className)} {...props}>
      <TeamSwitcher azironName={azironName} logoClass="h-10 w-10" />
      <div className="flex-1 w-full">
        <Card className="bg-white hover:bg-white text-black px-2 rounded-2xl w-full max-w-lg md:max-w-3xl lg:max-w-4xl xl:max-w-5xl mx-auto">
          {isSubmitting ? (
            <>
              {/* <Spinner className="text-white" variant="circle" size={100}  /> */}
              <div className="flex flex-col gap-4 items-center min-h-[360px] justify-center">
                {/* Spinner wrapper */}
                <div className="relative h-24 w-24 flex items-center justify-center">
                  {/* Thin rotating ring */}
                  <div className="absolute inset-1 rounded-full bg-[conic-gradient(#FFFFFF00_0%,#457BE5B2_70%,#FFFFFF00_100%)] animate-spin" />

                  {/* Inner circle */}
                  <div className="relative flex items-center justify-center h-20 w-20 rounded-full bg-white">
                    <img src={azironGroupedLogo} alt="Aziron logo" className="h-12 w-12" />
                  </div>
                </div>

                <p className="text-center text-black mt-4 text-xl font-semibold">
                  {t('login.authInProgress')}
                </p>

                <p className="text-center text-[#64748B] text-sm">
                  {t('login.authInProgressSubtitle')}
                </p>
              </div>
            </>
          ) : (
            <>
              <CardHeader className="text-center space-y-2">
                <div className="space-y-2">
                  <CardTitle className="text-2xl" data-testid="login-heading">
                    {t('login.title')}
                  </CardTitle>
                  <CardDescription className="text-[#64748B] text-sm">
                    {t('login.subtitle')}
                  </CardDescription>
                </div>
              </CardHeader>

              <CardContent>
                <form className="flex flex-col gap-4" noValidate onSubmit={onSubmit}>
                  {formError ? (
                    <div
                      data-testid="login-form-error"
                      className="rounded-md border border-destructive bg-destructive/10 p-3 text-sm text-destructive capitalize"
                    >
                      {formError}
                    </div>
                  ) : null}
                  <div className="grid gap-2">
                    {/* Server URL — shown only in Electron mode */}
                    {showUrlField && (
                      <div className="grid gap-2">
                        <label htmlFor="serverUrl" className="text-sm">
                          {t('login.serverUrlLabel')}
                        </label>
                        <Input
                          id="serverUrl"
                          name="serverUrl"
                          type="url"
                          value={values.serverUrl ?? ''}
                          onChange={onChange}
                          onBlur={onBlur}
                          autoComplete="url"
                          placeholder={t('login.serverUrlPlaceholder')}
                          aria-invalid={Boolean(touched.serverUrl && errors.serverUrl)}
                          aria-describedby="serverUrl-error"
                          className={cn(
                            'border-[#CBD5E1] focus-visible:ring-2 focus-visible:ring-[#CBD5E1]',
                            touched.serverUrl &&
                              errors.serverUrl &&
                              'border-destructive focus-visible:ring-0 focus-visible:ring-destructive text-destructive placeholder:text-destructive'
                          )}
                          isError={touched.serverUrl && errors.serverUrl}
                        />
                        {touched.serverUrl && errors.serverUrl && (
                          <p
                            id="serverUrl-error"
                            data-testid="serverUrl-error"
                            className="text-xs text-destructive"
                          >
                            {errors.serverUrl}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Email */}
                    <div className="grid gap-2">
                      <label htmlFor="username" className="text-sm">
                        {t('login.emailLabel')}
                      </label>

                      <Input
                        id="username"
                        name="username"
                        value={values.username}
                        onChange={onChange}
                        onBlur={onBlur}
                        autoComplete="username"
                        placeholder={t('login.emailPlaceholder')}
                        aria-invalid={Boolean(touched.username && errors.username)}
                        aria-describedby="username-error"
                        className={cn(
                          'border-[#CBD5E1] focus-visible:ring-2 focus-visible:ring-[#CBD5E1]',
                          touched.username &&
                            errors.username &&
                            'border-destructive focus-visible:ring-0 focus-visible:ring-destructive text-destructive placeholder:text-destructive'
                        )}
                        isError={touched.username && errors.username}
                      />

                      {touched.username && errors.username && (
                        <p
                          id="username-error"
                          data-testid="username-error"
                          className="text-xs text-destructive"
                        >
                          {errors.username}
                        </p>
                      )}
                    </div>

                    {/* Password */}
                    <div className="grid gap-2">
                      <div className="flex items-center">
                        <label htmlFor="password" className="text-sm">
                          {t('login.passwordLabel')}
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
                          placeholder={t('login.passwordPlaceholder')}
                          aria-invalid={Boolean(touched.password && errors.password)}
                          aria-describedby="password-error"
                          className={cn(
                            'border-[#CBD5E1] focus-visible:ring-2 focus-visible:ring-[#CBD5E1] pr-10',
                            touched.password &&
                              errors.password &&
                              'border-destructive focus-visible:ring-0 focus-visible:ring-destructive text-destructive placeholder:text-destructive'
                          )}
                          isError={touched.password && errors.password}
                        />

                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[grey] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          aria-label={
                            showPassword ? t('login.hidePassword') : t('login.showPassword')
                          }
                        >
                          {showPassword ? (
                            <Eye className="h-4 w-4 text-[#64748B]" />
                          ) : (
                            <EyeOff className="h-4 w-4" />
                          )}
                        </button>
                      </div>

                      {touched.password && errors.password && (
                        <p
                          id="password-error"
                          data-testid="password-error"
                          className="text-xs text-destructive"
                        >
                          {errors.password}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Login button */}
                  <Button
                    type="submit"
                    variant="outline"
                    className="w-full bg-[#2563EB] hover:bg-[#2563EB] border-[#2563EB] hover:border-[#2563EB] text-white hover:text-white hover:opacity-85"
                    disabled={isSubmitting}
                  >
                    {t('login.signInButton')}
                  </Button>

                  {/* Divider */}
                  <div className="relative text-center text-sm">
                    <span className="relative z-10 bg-white px-2 text-[#64748B]">
                      {t('login.orDivider')}
                    </span>
                    <div className="absolute inset-0 top-1/2 border-t border-[#E2E8F0]" />
                  </div>

                  {/* Microsoft SSO */}
                  <Button
                    variant="outline"
                    className="w-full hover:border-[#CBD5E1] bg-white text-black hover:text-text-black hover:bg-[oklch(0.9491_0_89.8756)]  border-[#CBD5E1] text-sm font-medium"
                    type="button"
                    onClick={onSSOLogin}
                  >
                    <MicrosoftIcon className="mr-2 h-4 w-4" />
                    {t('login.continueWithMicrosoft')}
                    {/* Remove copyright from inside the card, align below */}
                  </Button>
                </form>
              </CardContent>
            </>
          )}
        </Card>
      </div>
      <div className="flex items-center justify-center mt-2">
        <span className="text-white text-xs flex items-center gap-1">
          <Copyright className="w-4 h-4" /> {currentYear} Aziro, {t('login.copyright')}
        </span>
      </div>
    </div>
  );
}

LoginForm.propTypes = {
  className: PropTypes.string,
  values: PropTypes.shape({
    serverUrl: PropTypes.string,
    username: PropTypes.string,
    password: PropTypes.string,
  }),
  errors: PropTypes.shape({
    serverUrl: PropTypes.string,
    username: PropTypes.string,
    password: PropTypes.string,
  }),
  touched: PropTypes.shape({
    serverUrl: PropTypes.bool,
    username: PropTypes.bool,
    password: PropTypes.bool,
  }),
  formError: PropTypes.string,
  isSubmitting: PropTypes.bool,
  isValid: PropTypes.bool,
  onChange: PropTypes.func,
  onBlur: PropTypes.func,
  onSSOLogin: PropTypes.func,
  onSubmit: PropTypes.func,
  showUrlField: PropTypes.bool,
};
