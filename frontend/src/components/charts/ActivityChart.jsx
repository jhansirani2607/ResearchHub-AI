import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import { EmptyState, LoadingState } from '../ui/index.js';

const BREAKDOWN_META = [
  { key: 'uploads', label: 'Uploads', dot: 'bg-brand-600' },
  { key: 'analyses', label: 'Analyses', dot: 'bg-violet-600' },
  { key: 'questions', label: 'AI Questions', dot: 'bg-sky-600' },
  { key: 'comparisons', label: 'Comparisons', dot: 'bg-amber-500' },
  { key: 'saved', label: 'Saved', dot: 'bg-emerald-600' },
  { key: 'other', label: 'Other', dot: 'bg-slate-400' },
];

function ActivityTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  const details = BREAKDOWN_META.filter((item) => (point[item.key] || 0) > 0);

  return (
    <div className="min-w-[160px] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs shadow-elevated">
      <p className="font-semibold text-slate-900">{label}</p>
      <p className="mt-1 flex items-center justify-between gap-4 text-slate-600">
        <span>Total activities</span>
        <span className="font-semibold tabular-nums text-brand-700">
          {point.count}
        </span>
      </p>
      {details.length > 0 && (
        <div className="mt-2 space-y-1 border-t border-slate-100 pt-2">
          {details.map((item) => (
            <p
              key={item.key}
              className="flex items-center justify-between gap-4 text-slate-600"
            >
              <span className="inline-flex items-center gap-1.5">
                <span className={`h-2 w-2 rounded-full ${item.dot}`} />
                {item.label}
              </span>
              <span className="font-medium tabular-nums text-slate-900">
                {point[item.key]}
              </span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Recharts research activity visualization powered strictly by real MongoDB timestamps.
 * Displays an honest empty state when no activity exists in the selected window.
 */
export function ActivityChart({
  data = [],
  breakdown = null,
  days = 7,
  loading = false,
}) {
  if (loading) {
    return (
      <LoadingState
        title="Loading activity..."
        description={`Fetching real activity records for the last ${days} days.`}
        className="min-h-[260px]"
      />
    );
  }

  if (!data || data.length === 0) {
    return (
      <EmptyState
        icon={BarChart3}
        title="No activity recorded yet"
        description={`No research activities were recorded in the last ${days} days. Real activity points will appear here automatically as you use ResearchHub AI.`}
        className="min-h-[260px]"
      />
    );
  }

  const activeBreakdown = breakdown
    ? BREAKDOWN_META.filter((item) => (breakdown[item.key] || 0) > 0)
    : [];

  return (
    <div className="space-y-4">
      <div className="h-[250px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
            <defs>
              <linearGradient id="researchActivityFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.22} />
                <stop offset="95%" stopColor="#4f46e5" stopOpacity={0.01} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: '#64748b' }}
              axisLine={false}
              tickLine={false}
              minTickGap={16}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fontSize: 11, fill: '#64748b' }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip content={<ActivityTooltip />} />
            <Area
              type="monotone"
              dataKey="count"
              name="Activities"
              stroke="#4f46e5"
              strokeWidth={2}
              fill="url(#researchActivityFill)"
              activeDot={{ r: 5, fill: '#4f46e5', stroke: '#ffffff', strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {activeBreakdown.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3"
          aria-label="Activity breakdown by type"
        >
          {activeBreakdown.map((item) => (
            <span
              key={item.key}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-slate-50 px-2.5 py-1 text-xs text-slate-700"
            >
              <span className={`h-2 w-2 rounded-full ${item.dot}`} aria-hidden="true" />
              <span>{item.label}:</span>
              <span className="font-semibold tabular-nums text-slate-900">
                {breakdown[item.key]}
              </span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
