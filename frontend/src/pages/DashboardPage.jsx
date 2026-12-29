import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  BookmarkCheck,
  ExternalLink,
  FileCheck2,
  FileUp,
  RefreshCw,
  ServerOff,
  Upload,
} from 'lucide-react';
import { getModuleById } from '../config/modules.js';
import { useAuth } from '../context/AuthContext.jsx';
import {
  fetchDashboardActivityChart,
  fetchDashboardOverview,
} from '../services/dashboardService.js';
import { getApiErrorMessage } from '../services/api.js';
import { ActivityChart } from '../components/charts/ActivityChart.jsx';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DataTable,
  EmptyState,
  ErrorState,
  InfoBanner,
  StatCard,
} from '../components/ui/index.js';

const DASHBOARD_QUICK_ACCESS_IDS = [
  'upload',
  'discover',
  'library',
  'analysis',
  'ask-ai',
];

const QUICK_ACCESS_SUBTITLES = {
  upload: 'Add PDF papers to your library',
  discover: 'Search arXiv & academic literature',
  library: 'Manage uploaded & saved papers',
  analysis: 'Run structured 10-section analysis',
  'ask-ai': 'Ask cited questions with RAG',
};

const RANGE_OPTIONS = [
  { value: 7, label: '7D' },
  { value: 14, label: '14D' },
  { value: 30, label: '30D' },
];

function getStatusBadgeVariant(status) {
  const normalized = (status || '').toLowerCase();
  if (normalized === 'analyzed' || normalized === 'processed' || normalized === 'ready') {
    return 'success';
  }
  if (normalized === 'processing' || normalized === 'uploaded' || normalized === 'pending') {
    return 'brand';
  }
  if (normalized === 'ocr_required') {
    return 'warning';
  }
  if (normalized === 'failed' || normalized === 'error') {
    return 'danger';
  }
  return 'neutral';
}

const RECENT_PAPER_COLUMNS = [
  {
    key: 'title',
    label: 'Paper Title',
    render: (row) => (
      <span className="block max-w-[200px] truncate font-medium text-slate-900" title={row.title}>
        {row.title}
      </span>
    ),
  },
  {
    key: 'file_name',
    label: 'File Name',
    render: (row) => (
      <span className="block max-w-[150px] truncate text-xs text-slate-500" title={row.file_name}>
        {row.file_name || '—'}
      </span>
    ),
  },
  {
    key: 'uploaded_at',
    label: 'Upload Date',
    cellClassName: 'text-xs text-slate-500 whitespace-nowrap',
  },
  {
    key: 'status',
    label: 'Status',
    render: (row) => (
      <Badge variant={getStatusBadgeVariant(row.status)}>
        {(row.status || 'unknown').replace('_', ' ')}
      </Badge>
    ),
  },
  {
    key: 'actions',
    label: 'Actions',
    headerClassName: 'text-right',
    cellClassName: 'text-right whitespace-nowrap',
    render: () => (
      <Link
        to="/library"
        className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700"
      >
        Open
        <ExternalLink className="h-3 w-3" aria-hidden="true" />
      </Link>
    ),
  },
];

export function DashboardPage() {
  const { user } = useAuth();
  const [selectedDays, setSelectedDays] = useState(7);
  const [lastUpdated, setLastUpdated] = useState(null);

  const [state, setState] = useState({
    loading: true,
    error: null,
    data: null,
  });

  const [chartState, setChartState] = useState({
    loading: false,
    error: null,
  });

  const loadDashboard = useCallback(
    async (daysToLoad = selectedDays) => {
      setState((prev) => ({ ...prev, loading: true, error: null }));
      setChartState({ loading: false, error: null });
      try {
        const data = await fetchDashboardOverview(daysToLoad);
        setState({ loading: false, error: null, data });
        setLastUpdated(new Date().toLocaleTimeString());
      } catch (error) {
        setState({
          loading: false,
          error: getApiErrorMessage(error),
          data: null,
        });
      }
    },
    [selectedDays]
  );

  useEffect(() => {
    loadDashboard(selectedDays);
    // Initial fetch runs once on mount; range changes use handleRangeChange.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadChartRange = async (days) => {
    setSelectedDays(days);

    if (!state.data) {
      await loadDashboard(days);
      return;
    }

    setChartState({ loading: true, error: null });
    try {
      const chartData = await fetchDashboardActivityChart(days);
      setState((prev) => ({
        ...prev,
        data: prev.data
          ? {
              ...prev.data,
              days: chartData.days,
              activity_series: chartData.activity_series,
              activity_breakdown: chartData.activity_breakdown,
            }
          : prev.data,
      }));
      setChartState({ loading: false, error: null });
      setLastUpdated(new Date().toLocaleTimeString());
    } catch (error) {
      setChartState({
        loading: false,
        error: getApiErrorMessage(error),
      });
    }
  };

  const handleRangeChange = (days) => {
    if (days === selectedDays && !chartState.error) return;
    loadChartRange(days);
  };

  const { loading, error, data } = state;
  const quickAccessModules = DASHBOARD_QUICK_ACCESS_IDS.map((id) =>
    getModuleById(id)
  ).filter(Boolean);

  const recentPapers = Array.isArray(data?.recent_papers)
    ? data.recent_papers
    : [];
  const recentActivities = Array.isArray(data?.recent_activities)
    ? data.recent_activities
    : [];
  const activitySeries = Array.isArray(data?.activity_series)
    ? data.activity_series
    : [];

  return (
    <div className="space-y-6">
      {/* Welcome Section */}
      <section className="flex flex-col gap-4 rounded-2xl border border-slate-200/80 bg-gradient-to-br from-white via-white to-brand-50/60 p-6 shadow-card lg:flex-row lg:items-center lg:justify-between">
        <div className="max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="brand">Academic Workspace</Badge>
            {lastUpdated && !error && (
              <span className="text-xs text-slate-400">
                Updated at {lastUpdated}
              </span>
            )}
          </div>
          <h2 className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900">
            {user?.full_name
              ? `Welcome back, ${user.full_name}!`
              : 'Welcome back!'}
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            Manage your research papers, explore insights, and discover new
            research opportunities.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="secondary"
            size="md"
            icon={RefreshCw}
            loading={loading}
            onClick={() => loadDashboard(selectedDays)}
          >
            Refresh
          </Button>
          <Link to="/upload">
            <Button variant="primary" size="md" icon={Upload}>
              Upload Papers
            </Button>
          </Link>
        </div>
      </section>

      {/* Backend Error Notice (only shown when live API fails) */}
      {error && (
        <InfoBanner
          title="Unable to load live dashboard data"
          variant="error"
          icon={ServerOff}
        >
          {error}
        </InfoBanner>
      )}

      {/* 4 Dynamic Statistics Cards */}
      <section aria-label="Dashboard statistics">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Total Uploaded Papers"
            value={data?.total_uploaded_papers}
            hint="PDF papers in your library"
            icon={FileUp}
            tone="brand"
            loading={loading}
            error={Boolean(error)}
          />
          <StatCard
            label="Total Analyzed Papers"
            value={data?.total_analyzed_papers}
            hint="Papers with completed analysis records"
            icon={FileCheck2}
            tone="accent"
            loading={loading}
            error={Boolean(error)}
          />
          <StatCard
            label="Saved Research Insights"
            value={data?.saved_insights_count}
            hint="Saved summaries, gaps, ideas & proposals"
            icon={BookmarkCheck}
            tone="emerald"
            loading={loading}
            error={Boolean(error)}
          />
          <StatCard
            label="Total Research Activities"
            value={data?.total_activities_count}
            hint="Recorded workspace events"
            icon={Activity}
            tone="sky"
            loading={loading}
            error={Boolean(error)}
          />
        </div>
      </section>

      {/* Research Activity Chart & Quick Access */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Research Activity</CardTitle>
              <CardDescription>
                Real activity records over the last {selectedDays} days
              </CardDescription>
            </div>

            <div
              className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5"
              role="group"
              aria-label="Select chart date range"
            >
              {RANGE_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => handleRangeChange(option.value)}
                  aria-pressed={selectedDays === option.value}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    selectedDays === option.value
                      ? 'bg-white text-brand-700 shadow-sm'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </CardHeader>
          <CardContent>
            {chartState.error ? (
              <ErrorState
                title="Could not refresh activity chart"
                description={chartState.error}
                onRetry={() => loadChartRange(selectedDays)}
                retryLabel="Try Again"
              />
            ) : (
              <ActivityChart
                data={activitySeries}
                breakdown={data?.activity_breakdown}
                days={selectedDays}
                loading={loading || chartState.loading}
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Quick Access</CardTitle>
              <CardDescription>Core research tools</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {quickAccessModules.map((module) => {
              const Icon = module.icon;
              return (
                <Link
                  key={module.id}
                  to={module.path}
                  className="group flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-3 transition-colors hover:border-brand-200 hover:bg-brand-50/60"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-white text-brand-600">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-slate-800 group-hover:text-brand-700">
                        {module.label}
                      </span>
                      <span className="block truncate text-xs text-slate-500">
                        {QUICK_ACCESS_SUBTITLES[module.id]}
                      </span>
                    </span>
                  </span>
                  <ArrowRight
                    className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-600"
                    aria-hidden="true"
                  />
                </Link>
              );
            })}
          </CardContent>
        </Card>
      </div>

      {/* Recent Uploaded Papers & Recent Activities */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Recent Uploaded Papers</CardTitle>
              <CardDescription>Latest PDFs uploaded to your account</CardDescription>
            </div>
            <Link
              to="/library"
              className="text-xs font-medium text-brand-600 hover:text-brand-700"
            >
              View All →
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            <DataTable
              columns={RECENT_PAPER_COLUMNS}
              rows={recentPapers}
              loading={loading}
              emptyIcon={FileUp}
              emptyTitle="No papers uploaded yet"
              emptyDescription="Upload your first PDF research paper to start analyzing and tracking it here."
              emptyAction={
                <Link to="/upload">
                  <Button variant="subtle" size="sm" icon={Upload}>
                    Upload Papers
                  </Button>
                </Link>
              }
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Recent Activities</CardTitle>
              <CardDescription>Latest recorded workspace events</CardDescription>
            </div>
            <Link
              to="/history"
              className="text-xs font-medium text-brand-600 hover:text-brand-700"
            >
              View History →
            </Link>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-3 py-2" aria-label="Loading recent activities">
                {[1, 2, 3].map((item) => (
                  <div
                    key={item}
                    className="h-12 animate-pulse rounded-xl bg-slate-100"
                  />
                ))}
              </div>
            ) : recentActivities.length > 0 ? (
              <ul className="divide-y divide-slate-100">
                {recentActivities.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-start justify-between gap-3 py-3"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-slate-50 text-brand-600">
                        <Activity className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-800">
                          {item.title}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          <Badge variant="neutral">
                            {item.activity_type || item.action}
                          </Badge>
                          <span className="text-xs text-slate-500">
                            {item.timestamp}
                          </span>
                        </div>
                      </div>
                    </div>

                    {item.target_path && (
                      <Link
                        to={item.target_path}
                        aria-label={`Open ${item.activity_type || 'module'}`}
                        className="mt-1 shrink-0 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-brand-50 hover:text-brand-600"
                      >
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                icon={Activity}
                title="No recent activity yet"
                description="Your workspace activity will appear here as you upload papers, run analyses, ask questions, and save insights."
              />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
