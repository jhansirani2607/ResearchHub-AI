const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const PASSWORD_RULES = [
  {
    id: 'length',
    label: 'At least 8 characters',
    test: (value) => value.length >= 8,
  },
];

export function validateFullName(rawValue) {
  const trimmed = (rawValue || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      error: 'Name is required.',
    };
  }
  return { valid: true, error: '' };
}

export function validateEmailFormat(rawValue) {
  const trimmed = (rawValue || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      error: 'Email address is required.',
    };
  }
  if (!EMAIL_REGEX.test(trimmed)) {
    return {
      valid: false,
      error: 'Please enter a valid email address.',
    };
  }
  // Format validation only — does not prove the mailbox exists.
  return { valid: true, error: '' };
}

export function evaluatePasswordRules(password = '') {
  const results = PASSWORD_RULES.map((rule) => ({
    id: rule.id,
    label: rule.label,
    passed: rule.test(password),
  }));
  const allPassed = results.every((rule) => rule.passed);
  return {
    results,
    valid: allPassed,
    error: allPassed ? '' : 'Password must be at least 8 characters.',
  };
}

export function validateConfirmPassword(password, confirmPassword) {
  if (!confirmPassword) {
    return {
      valid: false,
      error: 'Please confirm your password.',
    };
  }
  if (password !== confirmPassword) {
    return {
      valid: false,
      error: 'Passwords do not match.',
    };
  }
  return { valid: true, error: '' };
}
