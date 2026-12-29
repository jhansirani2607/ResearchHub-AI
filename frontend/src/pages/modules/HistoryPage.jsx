import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, ArrowRight, History as HistoryIcon } from 'lucide-react';
import { fetchActivityHistory } from '../../services/researchService.js';
import { getApiErrorMessage } from '../../services/api.js';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  InfoBanner,
  Input,
  LoadingState,
  Select,
} from '../../components/ui/index.js';

export function HistoryPage() {
  const [items, setItems] = useState([]);
  const [actionFilter, setActionFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchActivityHistory({
        action: actionFilter,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      });
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [actionFilter, dateFrom, dateTo]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
        <Badge variant="neutral">Personal · Activity Log</Badge>
        <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
          History
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Chronological record of your real workspace actions across uploads,
          analyses, questions, comparisons, ideas, and proposals.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          <Select
            id="hist-action"
            label="Activity type"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            options={[
              { value: 'all', label: 'All Activities' },
              { value: 'paper_uploaded', label: 'Paper Uploads' },
              { value: 'paper_analyzed', label: 'Paper Analyses' },
              { value: 'ai_question', label: 'AI Questions' },
              { value: 'paper_comparison', label: 'Comparisons' },
              { value: 'research_gap', label: 'Gap Validations' },
              { value: 'contradiction_analysis', label: 'Contradiction Analyses' },
              { value: 'research_idea', label: 'Research Ideas' },
              { value: 'methodology_report', label: 'Methodology Reports' },
              { value: 'proposal_generated', label: 'Proposals' },
              { value: 'research_saved', label: 'Saved Items' },
            ]}
          />
          <Input
            id="hist-from"
            type="date"
            label="From date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
          />
          <Input
            id="hist-to"
            type="date"
            label="To date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
          />
        </div>
      </div>

      {error && (
        <InfoBanner variant="error" title="History error">
          {error}
        </InfoBanner>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Timeline ({items.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <LoadingState title="Loading activity timeline..." />
          ) : items.length === 0 ? (
            <EmptyState
              icon={HistoryIcon}
              title="No matching activity"
              description="Your real activity records will appear here as you use ResearchHub AI."
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-start justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-brand-600">
                      <Activity className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900">
                        {item.title}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <Badge variant="neutral">{item.activity_type}</Badge>
                        <span className="text-xs text-slate-500">{item.timestamp}</span>
                      </div>
                    </div>
                  </div>
                  {item.target_path && (
                    <Link to={item.target_path}>
                      <Button variant="ghost" size="sm" icon={ArrowRight}>
                        Open
                      </Button>
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
