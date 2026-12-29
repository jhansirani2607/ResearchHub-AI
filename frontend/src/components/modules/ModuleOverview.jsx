import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, ShieldCheck } from 'lucide-react';
import { getModuleByPath } from '../../config/modules.js';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  InfoBanner,
} from '../ui/index.js';

/**
 * Reusable honest scaffold for modules whose backend endpoints are scheduled in later phases.
 * Contains zero fake data and zero non-functional buttons.
 */
export function ModuleOverview({ module }) {
  const Icon = module.icon;
  const relatedModules = (module.relatedPaths || [])
    .map((path) => getModuleByPath(path))
    .filter(Boolean);

  return (
    <div className="space-y-6">
      {/* Header summary */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-brand-100 bg-brand-50 text-brand-600">
            <Icon className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="neutral">{module.sectionLabel}</Badge>
              <Badge variant="accent">Scheduled: {module.phase}</Badge>
            </div>
            <h2 className="mt-2 text-xl font-bold tracking-tight text-slate-900">
              {module.label}
            </h2>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-600">
              {module.description}
            </p>
          </div>
        </div>

        <Link to="/" className="shrink-0">
          <Button variant="secondary" size="sm" icon={ArrowLeft}>
            Back to Dashboard
          </Button>
        </Link>
      </div>

      {/* Evidence transparency note */}
      {module.evidenceNote && (
        <InfoBanner
          title="Evidence & Transparency Standard"
          variant="info"
          icon={ShieldCheck}
        >
          {module.evidenceNote}
        </InfoBanner>
      )}

      {/* Main grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Honest Empty State */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Workspace Area</CardTitle>
              <CardDescription>
                Connected to live FastAPI endpoints starting in {module.phase}
              </CardDescription>
            </div>
            <Badge variant="warning">Backend pending</Badge>
          </CardHeader>
          <CardContent>
            <EmptyState
              icon={Icon}
              title={`No ${module.label.toLowerCase()} data yet`}
              description={`This module's interactive UI and real backend integration are planned for ${module.phase}. Placeholder or mock data is intentionally omitted.`}
              action={
                <Link to="/">
                  <Button variant="subtle" size="sm">
                    Return to Dashboard
                  </Button>
                </Link>
              }
            />
          </CardContent>
        </Card>

        {/* Planned capabilities + working links */}
        <div className="space-y-6">
          {module.capabilities?.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Planned Capabilities</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2.5 text-sm text-slate-600">
                  {module.capabilities.map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-brand-500"
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          {relatedModules.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Related Modules</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {relatedModules.map((related) => {
                  const RelatedIcon = related.icon;
                  return (
                    <Link
                      key={related.id}
                      to={related.path}
                      className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:border-brand-200 hover:bg-brand-50/60 hover:text-brand-700"
                    >
                      <span className="flex items-center gap-2.5">
                        <RelatedIcon className="h-4 w-4 text-slate-400" aria-hidden="true" />
                        {related.label}
                      </span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  );
                })}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
