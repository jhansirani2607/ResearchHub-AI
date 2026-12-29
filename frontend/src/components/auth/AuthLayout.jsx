import { useEffect, useState } from 'react';
import { BookOpen, ServerOff } from 'lucide-react';
import { checkBackendHealth } from '../../services/authService.js';
import { Badge } from '../ui/index.js';

export function AuthLayout({ title, subtitle, children, footer }) {
  const [serviceWarning, setServiceWarning] = useState(null);

  useEffect(() => {
    let active = true;
    checkBackendHealth()
      .then((data) => {
        if (!active) return;
        if (data?.database !== 'connected') {
          setServiceWarning('Database connection unavailable');
        } else if (data?.jwt_configured === false) {
          setServiceWarning('Auth secret not configured yet');
        } else {
          setServiceWarning(null);
        }
      })
      .catch(() => {
        if (active) {
          setServiceWarning('Service unavailable — start backend server');
        }
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-slate-50 via-white to-brand-50/70 px-4 py-10">
      <div className="w-full max-w-md space-y-5">
        {/* Brand */}
        <div className="flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-600 to-accent-600 text-white shadow-sm">
            <BookOpen className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-3 text-xl font-bold tracking-tight text-slate-900">
            ResearchHub AI
          </h1>
          <p className="mt-1 text-xs font-medium text-slate-500">
            AI-Powered Research Assistant for Paper Analysis &amp; Idea Discovery
          </p>

          {/* Only shown when backend or database genuinely fails */}
          {serviceWarning && (
            <div className="mt-3">
              <Badge variant="warning">
                <ServerOff className="h-3 w-3" aria-hidden="true" />
                {serviceWarning}
              </Badge>
            </div>
          )}
        </div>

        {/* Auth Card */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-elevated sm:p-7">
          <div className="mb-5">
            <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
            {subtitle && (
              <p className="mt-1 text-xs text-slate-500">{subtitle}</p>
            )}
          </div>

          {children}
        </div>

        {footer && (
          <div className="text-center text-sm text-slate-600">{footer}</div>
        )}
      </div>
    </div>
  );
}
