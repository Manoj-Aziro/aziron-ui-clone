import { useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate, useLocation } from 'react-router-dom';
import { toast } from 'sonner';

import { LoginForm } from '@/components/login-form';
import { useAuth } from '@/hooks/use-auth';
import { useDispatch } from 'react-redux';
import { login } from '@/redux/slices/authSlice';
import { safeInternalRedirect } from '@/services/pulseFixState';
import { extractRedirectUriFromSearch, isVscodeRedirect } from '@/utils/oauth';

const initialFormValues = {
  username: '',
  password: '',
};

const validationRules = {
  username: [
    (value) => (!value?.trim() ? 'Username is required' : ''),
    (value) => (value?.trim().length < 3 ? 'Username must be at least 3 characters' : ''),
    (value) =>
      !/^[a-zA-Z0-9_]+$/.test(value?.trim() ?? '')
        ? 'Username must contain only letters, numbers and underscores'
        : '',
  ],
  password: [
    (value) => (!value ? 'Password is required' : ''),
    // (value) => (value?.length < 6 ? 'Password must be at least 6 characters' : ''),
    // (value) =>
    //   !/(?=.*[A-Z])/.test(value) ? 'Password must contain at least one uppercase letter' : '',
    // (value) =>
    //   !/(?=.*[a-z])/.test(value) ? 'Password must contain at least one lowercase letter' : '',
    // (value) => (!/(?=.*[0-9])/.test(value) ? 'Password must contain at least one number' : ''),
    // (value) =>
    //   !/(?=.*[!@#$%^&*])/.test(value) ? 'Password must contain at least one special character' : '',
  ],
};

const runValidation = (fieldName, value) => {
  const rules = validationRules[fieldName] ?? [];

  for (const validate of rules) {
    const result = validate(value);

    if (result) {
      return result;
    }
  }

  return '';
};

const validateAll = (values) =>
  Object.keys(validationRules).reduce((acc, fieldName) => {
    acc[fieldName] = runValidation(fieldName, values[fieldName]);
    return acc;
  }, {});

export default function Login() {
  const { isAuthenticated } = useAuth();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const [formValues, setFormValues] = useState(initialFormValues);
  const [formErrors, setFormErrors] = useState(() => validateAll(initialFormValues));
  const [touched, setTouched] = useState({ username: false, password: false });
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSubmittingRef = useRef(false);

  const redirectPath = useMemo(() => safeInternalRedirect(location.state?.from), [location.state]);
  const requestedRedirectUri = useMemo(
    () => extractRedirectUriFromSearch(location.search),
    [location.search]
  );

  const isFormValid = useMemo(() => {
    const errors = validateAll(formValues);
    return Object.values(errors).every((message) => !message);
  }, [formValues]);

  if (isAuthenticated) {
    if (isVscodeRedirect(requestedRedirectUri)) {
      return <Navigate to={{ pathname: '/auth/callback', search: location.search }} replace />;
    }

    return <Navigate to={redirectPath} replace />;
  }

  const handleChange = (event) => {
    const { name, value } = event.target;

    if (!(name in formValues)) {
      return;
    }

    setFormValues((prev) => ({ ...prev, [name]: value }));
    setFormErrors((prev) => ({ ...prev, [name]: runValidation(name, value) }));
  };

  const handleBlur = (event) => {
    const { name } = event.target;

    if (!(name in formValues)) {
      return;
    }

    setTouched((prev) => ({ ...prev, [name]: true }));
    setFormErrors((prev) => ({ ...prev, [name]: runValidation(name, formValues[name]) }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    // Prevent duplicate submissions
    if (isSubmitting) {
      return;
    }

    setFormError('');

    const nextErrors = validateAll(formValues);
    setFormErrors(nextErrors);
    setTouched({ username: true, password: true });

    const hasErrors = Object.values(nextErrors).some(Boolean);

    if (hasErrors) {
      return;
    }

    isSubmittingRef.current = true;
    setIsSubmitting(true);

    try {
      const result = await dispatch(
        login({
          username: formValues.username.trim(),
          password: formValues.password,
        })
      );

      if (login.fulfilled.match(result)) {
        navigate(redirectPath, { replace: true });
      } else {
        throw new Error(result.error?.message || 'Login failed');
      }
    } catch (error) {
      const message = error?.message || 'Unable to login. Please try again later.';
      setFormError(message);
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleSSOLogin = () => {
    const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

    // Validate environment variables
    if (!googleClientId) {
      toast.error('Google OAuth is not properly configured. Please contact support.');
      return;
    }

    const redirectUri = `${window.location.origin}/auth/callback`;
    const scope = 'email profile';

    // Properly encode URL parameters
    const params = new globalThis.URLSearchParams({
      client_id: googleClientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: scope,
      access_type: 'offline',
      prompt: 'consent',
    });

    if (requestedRedirectUri) {
      params.set('state', requestedRedirectUri);
    } else if (redirectPath !== '/dashboard') {
      params.set('state', redirectPath);
    }

    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;

    window.location.href = authUrl;
  };

  return (
    <LoginForm
      onSubmit={handleSubmit}
      values={formValues}
      errors={formErrors}
      touched={touched}
      formError={formError}
      onChange={handleChange}
      onBlur={handleBlur}
      onSSOLogin={handleSSOLogin}
      isSubmitting={isSubmitting}
      isValid={isFormValid}
    />
  );
}
