import { useMemo, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';

import { LoginForm } from '@/components/login-form';
import { useAuth, useAuthActions } from '@/hooks/use-auth';
import { login as loginRequest } from '@/services/apiService';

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
    (value) => (value?.length < 6 ? 'Password must be at least 6 characters' : ''),
    (value) =>
      !/(?=.*[A-Z])/.test(value) ? 'Password must contain at least one uppercase letter' : '',
    (value) =>
      !/(?=.*[a-z])/.test(value) ? 'Password must contain at least one lowercase letter' : '',
    (value) => (!/(?=.*[0-9])/.test(value) ? 'Password must contain at least one number' : ''),
    (value) =>
      !/(?=.*[!@#$%^&*])/.test(value) ? 'Password must contain at least one special character' : '',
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
  const { login: loginAction } = useAuthActions();
  const navigate = useNavigate();
  const location = useLocation();
  const [formValues, setFormValues] = useState(initialFormValues);
  const [formErrors, setFormErrors] = useState(() => validateAll(initialFormValues));
  const [touched, setTouched] = useState({ username: false, password: false });
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const redirectPath = useMemo(() => {
    if (location.state?.from?.pathname && location.state.from.pathname !== '/login') {
      return location.state.from.pathname;
    }

    return '/';
  }, [location.state]);

  const isFormValid = useMemo(() => {
    const errors = validateAll(formValues);
    return Object.values(errors).every((message) => !message);
  }, [formValues]);

  if (isAuthenticated) {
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
    setFormError('');

    const nextErrors = validateAll(formValues);
    setFormErrors(nextErrors);
    setTouched({ username: true, password: true });

    const hasErrors = Object.values(nextErrors).some(Boolean);

    if (hasErrors) {
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await loginRequest({
        username: formValues.username.trim(),
        password: formValues.password,
      });

      const payload = response?.data ?? response;

      loginAction({
        token: payload.token,
        refreshToken: payload.refresh_token,
        expiresAt: payload.expires_at,
        user: payload.user,
      });

      navigate(redirectPath, { replace: true });
    } catch (error) {
      const message =
        error?.response?.data?.message ||
        error?.message ||
        'Unable to login. Please try again later.';
      setFormError(message);
    } finally {
      setIsSubmitting(false);
    }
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
      isSubmitting={isSubmitting}
      isValid={isFormValid}
    />
  );
}
