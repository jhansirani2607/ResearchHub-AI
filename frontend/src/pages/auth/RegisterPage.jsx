import { useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Check, Eye, EyeOff, UserPlus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { getApiErrorMessage } from '../../services/api.js';
import {
  evaluatePasswordRules,
  validateConfirmPassword,
  validateEmailFormat,
  validateFullName,
} from '../../utils/validation.js';
import { AuthLayout } from '../../components/auth/AuthLayout.jsx';
import { Button, InfoBanner, Input } from '../../components/ui/index.js';

export function RegisterPage() {
  const { isAuthenticated, register } = useAuth();
  const navigate = useNavigate();
  const isSubmittingRef = useRef(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [touched, setTouched] = useState({
    fullName: false,
    email: false,
    password: false,
    confirmPassword: false,
  });

  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');
  const [emailServerError, setEmailServerError] = useState('');

  const nameValidation = useMemo(() => validateFullName(fullName), [fullName]);
  const emailValidation = useMemo(() => validateEmailFormat(email), [email]);
  const passwordValidation = useMemo(
    () => evaluatePasswordRules(password),
    [password]
  );
  const confirmValidation = useMemo(
    () => validateConfirmPassword(password, confirmPassword),
    [password, confirmPassword]
  );

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  // Show Name and Email errors only after leaving the field (onBlur)
  const nameError = touched.fullName ? nameValidation.error : '';
  const emailError =
    emailServerError || (touched.email ? emailValidation.error : '');

  const passwordError = touched.password ? passwordValidation.error : '';

  const confirmStarted = confirmPassword.length > 0;
  const confirmError =
    touched.confirmPassword || confirmStarted ? confirmValidation.error : '';

  const isFormValid =
    nameValidation.valid &&
    emailValidation.valid &&
    passwordValidation.valid &&
    confirmValidation.valid &&
    acceptedTerms &&
    !emailServerError;

  const missingHint = (() => {
    if (isFormValid) return '';
    if (!nameValidation.valid) return 'Enter your full name to continue.';
    if (emailServerError) return '';
    if (!emailValidation.valid) return 'Enter a valid email address to continue.';
    if (!passwordValidation.valid)
      return 'Use a password with at least 8 characters.';
    if (!confirmValidation.valid)
      return 'Confirm password must match your password.';
    if (!acceptedTerms)
      return 'Check Terms and Conditions to create your account.';
    return '';
  })();

  const markTouched = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSubmittingRef.current) return;

    setServerError('');
    setEmailServerError('');
    setTouched({
      fullName: true,
      email: true,
      password: true,
      confirmPassword: true,
    });

    if (!isFormValid) return;

    const cleanedName = fullName.trim();
    const cleanedEmail = email.trim();

    isSubmittingRef.current = true;
    setSubmitting(true);
    try {
      await register({
        fullName: cleanedName,
        email: cleanedEmail,
        password,
      });

      // Navigate with safe email-only state (never pass or store password)
      navigate('/login', {
        replace: true,
        state: {
          registeredEmail: cleanedEmail,
          justRegistered: true,
        },
      });
    } catch (err) {
      if (err?.response?.status === 409) {
        setEmailServerError('This email is already used.');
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
      activeTab="register"
      title="Create your account"
      subtitle="Set up your personal academic workspace."
      footer={
        <>
          Already have an account?{' '}
          <Link
            to="/login"
            className="font-semibold text-brand-600 hover:text-brand-700"
          >
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {serverError && (
          <InfoBanner variant="error" title="Couldn't create account">
            {serverError}
          </InfoBanner>
        )}

        {/* Full Name */}
        <Input
          id="register-name"
          type="text"
          label="Full name"
          autoComplete="name"
          placeholder="e.g., Ananya Rao"
          value={fullName}
          onChange={(event) => setFullName(event.target.value)}
          onBlur={() => markTouched('fullName')}
          error={nameError}
          valid={nameValidation.valid}
          required
        />

        {/* Email Address */}
        <Input
          id="register-email"
          type="email"
          label="Email address"
          autoComplete="email"
          placeholder="name@university.edu"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            if (emailServerError) setEmailServerError('');
            if (serverError) setServerError('');
          }}
          onBlur={() => {
            markTouched('email');
          }}
          error={emailError}
          valid={emailValidation.valid && !emailServerError}
          required
        />

        {/* Password + Live Requirements Checklist */}
        <div className="space-y-2">
          <Input
            id="register-password"
            type={showPassword ? 'text' : 'password'}
            label="Password"
            autoComplete="new-password"
            placeholder="Create a strong password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            onBlur={() => markTouched('password')}
            error={passwordError}
            valid={passwordValidation.valid}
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

          {!passwordError && (
            <p
              className={`flex items-center gap-1.5 text-xs ${
                passwordValidation.valid
                  ? 'font-medium text-emerald-600'
                  : 'text-slate-500'
              }`}
            >
              {passwordValidation.valid && (
                <Check className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
              )}
              At least 8 characters
            </p>
          )}
        </div>

        {/* Confirm Password */}
        <Input
          id="register-confirm"
          type={showConfirmPassword ? 'text' : 'password'}
          label="Confirm password"
          autoComplete="new-password"
          placeholder="Re-enter your password"
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          onBlur={() => markTouched('confirmPassword')}
          error={confirmError}
          valid={confirmStarted && confirmValidation.valid}
          required
          rightElement={
            <button
              type="button"
              onClick={() => setShowConfirmPassword((prev) => !prev)}
              aria-label={
                showConfirmPassword
                  ? 'Hide confirm password'
                  : 'Show confirm password'
              }
              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              {showConfirmPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          }
        />

        {/* Terms & Conditions */}
        <label
          htmlFor="register-terms"
          className="flex cursor-pointer items-start gap-2.5 rounded-lg pt-1 text-xs text-slate-600"
        >
          <input
            id="register-terms"
            type="checkbox"
            checked={acceptedTerms}
            onChange={(event) => setAcceptedTerms(event.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
          />
          <span>
            I agree to the{' '}
            <span className="font-medium text-slate-800">
              Terms and Conditions
            </span>{' '}
            and understand my research papers remain private to my account.
          </span>
        </label>

        <div className="space-y-1.5 pt-1">
          <Button
            type="submit"
            variant="primary"
            size="lg"
            icon={UserPlus}
            loading={submitting}
            disabled={!isFormValid || submitting}
            className="w-full"
          >
            Create Account
          </Button>
          {missingHint && (
            <p className="text-center text-xs text-slate-500">{missingHint}</p>
          )}
        </div>
      </form>
    </AuthLayout>
  );
}
