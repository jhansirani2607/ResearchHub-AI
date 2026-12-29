import { AlertCircle, Info, Loader2, RotateCcw } from 'lucide-react';
import { Button } from './Button.jsx';

export function LoadingState({
  title = 'Loading...',
  description = 'Please wait while we fetch data from the server.',
  className = '',
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-col items-center justify-center px-6 py-10 text-center ${className}`}
    >
      <Loader2
        className="h-7 w-7 animate-spin text-brand-600"
        aria-hidden="true"
      />
      <p className="mt-3 text-sm font-medium text-slate-800">{title}</p>
      {description && (
        <p className="mt-1 max-w-md text-xs text-slate-500">{description}</p>
      )}
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className = '',
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center px-6 py-10 text-center ${className}`}
    >
      {Icon && (
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-400">
          <Icon className="h-6 w-6" aria-hidden="true" />
        </div>
      )}
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      {description && (
        <p className="mt-1.5 max-w-md text-sm leading-relaxed text-slate-500">
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = 'Unable to load data',
  description = 'The request could not be completed. Please try again.',
  onRetry,
  retryLabel = 'Retry',
  className = '',
}) {
  return (
    <div
      role="alert"
      className={`flex flex-col items-center justify-center rounded-xl border border-rose-200 bg-rose-50/70 px-6 py-8 text-center ${className}`}
    >
      <div className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
        <AlertCircle className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="text-sm font-semibold text-rose-900">{title}</h3>
      <p className="mt-1 max-w-md text-xs leading-relaxed text-rose-700">
        {description}
      </p>
      {onRetry && (
        <Button
          variant="secondary"
          size="sm"
          icon={RotateCcw}
          onClick={onRetry}
          className="mt-4 border-rose-200 text-rose-800 hover:bg-rose-100"
        >
          {retryLabel}
        </Button>
      )}
    </div>
  );
}

export function InfoBanner({
  title,
  children,
  variant = 'info',
  icon: CustomIcon,
  className = '',
}) {
  const styles = {
    info: 'border-brand-200/80 bg-brand-50/60 text-brand-900',
    warning: 'border-amber-200 bg-amber-50/80 text-amber-900',
    success: 'border-emerald-200 bg-emerald-50/70 text-emerald-900',
    error: 'border-rose-200 bg-rose-50/80 text-rose-900',
  };

  const iconColors = {
    info: 'text-brand-600',
    warning: 'text-amber-600',
    success: 'text-emerald-600',
    error: 'text-rose-600',
  };

  const Icon =
    CustomIcon ||
    (variant === 'warning' || variant === 'error' ? AlertCircle : Info);

  return (
    <div
      className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm ${
        styles[variant] || styles.info
      } ${className}`}
    >
      <Icon
        className={`mt-0.5 h-4 w-4 shrink-0 ${
          iconColors[variant] || iconColors.info
        }`}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        <div className="text-xs leading-relaxed opacity-90">{children}</div>
      </div>
    </div>
  );
}
