import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, LogIn } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { getApiErrorMessage } from '../../services/api.js';
import { validateEmailFormat } from '../../utils/validation.js';
import { AuthLayout } from '../../components/auth/AuthLayout.jsx';
import { Button, InfoBanner, Input } from '../../components/ui/index.js';

export function LoginPage() {
  const { isAuthenticated, login, authError } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const passwordInputRef = useRef(null);
  const isSubmittingRef = useRef(false);

  // Only populate email when arriving directly from Register via navigation state.
  // Never store email or password in localStorage/sessionStorage/URL.
  const [email, setEmail] = useState(
    () => location.state?.registeredEmail || ''
  );
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [touched, setTouched] = useState({
    email: false,
    password: false,
  });

  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');
  const [showSuccessAlert, setShowSuccessAlert] = useState(() =>
    Boolean(location.state?.justRegistered)
  );

  const redirectTo = location.state?.from?.pathname || '/';

  // Clear browser history state after reading it so a browser refresh starts empty.
  useEffect(() => {
    if (location.state?.registeredEmail || location.state?.justRegistered) {
      window.history.replaceState({}, document.title);
    }
    if (location.state?.registeredEmail) {
      // Focus the empty password field so the user can type their password immediately
      passwordInputRef.current?.focus();
    }
  }, [location.state]);

  const emailValidation = useMemo(() => validateEmailFormat(email), [email]);

  if (isAuthenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  const emailError = touched.email ? emailValidation.error : '';
  const passwordError =
    touched.password && !password ? 'Password is required.' : '';

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSubmittingRef.current) return;

    setServerError('');
    setTouched({ email: true, password: true });

    if (!emailValidation.valid || !password) {
      if (!password && emailValidation.valid) {
        passwordInputRef.current?.focus();
      }
      return;
    }

    isSubmittingRef.current = true;
    setSubmitting(true);
    try {
      await login({ email: email.trim(), password });
      navigate(redirectTo, { replace: true });
    } catch (err) {
      if (err?.response?.status === 401) {
        setServerError('Invalid email or password.');
      } else {
        setServerError(getApiErrorMessage(err));
      }
    } finally {
      isSubmittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      activeTab="login"
      title="Welcome back"
      subtitle="Sign in with your account to continue your research."
      footer={
        <>
          Don&apos;t have an account?{' '}
          <Link
            to="/register"
            className="font-semibold text-brand-600 hover:text-brand-700"
          >
            Create an account
          </Link>
        </>
      }
    >
      <form
        onSubmit={handleSubmit}
        className="space-y-4"
        autoComplete="off"
        noValidate
      >
        {showSuccessAlert && !serverError && (
          <InfoBanner variant="success" title="Registration Successful!">
            Your account has been created. Please enter your password to sign in.
          </InfoBanner>
        )}

        {/* Email field (prefilled strictly from Register navigation state; empty on refresh) */}
        <Input
          id="login-email"
          type="email"
          label="Email address"
          autoComplete="email"
          placeholder="name@university.edu"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            if (serverError) setServerError('');
          }}
          onBlur={() => {
            setTouched((prev) => ({ ...prev, email: true }));
          }}
          error={emailError}
          valid={emailValidation.valid}
          required
        />

        {/* Password field (user always enters manually) */}
        <Input
          ref={passwordInputRef}
          id="login-password"
          type={showPassword ? 'text' : 'password'}
          label="Password"
          autoComplete="new-password"
          placeholder="Enter your password"
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
            if (showSuccessAlert) setShowSuccessAlert(false);
            if (serverError) setServerError('');
          }}
          onBlur={() => setTouched((prev) => ({ ...prev, password: true }))}
          error={passwordError}
          required
          rightElement={
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          }
        />

        {(serverError || authError) && (
          <p role="alert" className="text-xs font-medium text-rose-600">
            {serverError || authError}
          </p>
        )}

        <Button
          type="submit"
          variant="primary"
          size="lg"
          icon={LogIn}
          loading={submitting}
          disabled={submitting}
          className="mt-1 w-full"
        >
          Sign In
        </Button>
      </form>
    </AuthLayout>
  );
}
