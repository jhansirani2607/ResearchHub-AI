import { Card } from './Card.jsx';

/**
 * Displays a dashboard metric without inventing fake values.
 * Renders a skeleton when loading, "—" when unavailable/empty, or the real value from the backend.
 */
export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  loading = false,
  error = false,
  tone = 'brand',
}) {
  const toneClasses = {
    brand: 'bg-brand-50 text-brand-600 border-brand-100',
    accent: 'bg-accent-50 text-accent-600 border-accent-100',
    sky: 'bg-sky-50 text-sky-600 border-sky-100',
    emerald: 'bg-emerald-50 text-emerald-600 border-emerald-100',
  };

  const hasValue = value !== null && value !== undefined && value !== '';

  return (
    <Card className="p-5 transition-shadow duration-150 hover:shadow-elevated">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            {label}
          </p>

          {loading ? (
            <div
              className="mt-3 h-7 w-20 animate-pulse rounded-md bg-slate-200"
              aria-label={`Loading ${label}`}
            />
          ) : (
            <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
              {hasValue && !error ? value : '—'}
            </p>
          )}

          <p className="mt-1.5 text-xs text-slate-500">
            {loading
              ? 'Checking backend...'
              : error
              ? 'Awaiting backend connection'
              : hint}
          </p>
        </div>

        {Icon && (
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
              toneClasses[tone] || toneClasses.brand
            }`}
          >
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
        )}
      </div>
    </Card>
  );
}
