import { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Search, TrendingUp } from 'lucide-react';
import { fetchResearchTrends } from '../../services/researchService.js';
import { getApiErrorMessage } from '../../services/api.js';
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
  Input,
  LoadingState,
  Select,
} from '../../components/ui/index.js';

export function ResearchTrendAnalysisPage() {
  const [mode, setMode] = useState('library');
  const [topic, setTopic] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadTrends = useCallback(async (targetMode = mode, targetTopic = topic) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchResearchTrends({
        mode: targetMode,
        topic: targetMode === 'discover' ? targetTopic.trim() : undefined,
      });
      setData(res);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [mode, topic]);

  useEffect(() => {
    loadTrends('library', '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
        <Badge variant="brand">Research Discovery · Metadata Analytics</Badge>
        <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
          Research Trend Analysis
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Computed strictly from real retrieved publication metadata — never
          invented trend values.
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadTrends(mode, topic);
          }}
          className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-12"
        >
          <div className="md:col-span-3">
            <Select
              id="trend-mode"
              value={mode}
              onChange={(e) => setMode(e.target.value)}
              options={[
                { value: 'library', label: 'My Library Metadata' },
                { value: 'discover', label: 'Live Topic Search (arXiv/S2)' },
              ]}
            />
          </div>
          <div className="md:col-span-6">
            <Input
              id="trend-topic"
              placeholder={
                mode === 'discover'
                  ? 'Enter research topic (e.g., large language models)...'
                  : 'Switch to Live Topic Search to analyze external papers'
              }
              value={topic}
              disabled={mode !== 'discover'}
              onChange={(e) => setTopic(e.target.value)}
            />
          </div>
          <div className="md:col-span-3">
            <Button
              type="submit"
              variant="primary"
              icon={Search}
              loading={loading}
              disabled={mode === 'discover' && topic.trim().length < 2}
              className="w-full"
            >
              Analyze Trends
            </Button>
          </div>
        </form>
      </div>

      {error && (
        <InfoBanner variant="error" title="Trend error">
          {error}
        </InfoBanner>
      )}
      {data?.warnings?.map((w, i) => (
        <InfoBanner key={i} variant="warning" title="Source notice">
          {w}
        </InfoBanner>
      ))}

      {loading ? (
        <LoadingState title="Calculating metadata trends..." />
      ) : !data || data.dataset_size === 0 ? (
        <Card>
          <CardContent>
            <EmptyState
              icon={TrendingUp}
              title="No publication metadata available"
              description="Upload/save papers to My Library or switch to Live Topic Search to analyze real publication trends."
            />
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <Badge variant="brand">Source: {data.dataset_source}</Badge>
            <Badge variant="neutral">Dataset size: {data.dataset_size} papers</Badge>
            <Badge variant="accent">Date range: {data.date_range}</Badge>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Publications by Year</CardTitle>
                  <CardDescription>Based on {data.dataset_size} retrieved papers</CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                {data.publications_by_year?.length > 0 ? (
                  <div className="h-[260px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.publications_by_year}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis dataKey="year" tick={{ fontSize: 12, fill: '#64748b' }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                        <Tooltip />
                        <Bar dataKey="count" name="Papers" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">No year metadata available.</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Popular Algorithms</CardTitle>
              </CardHeader>
              <CardContent>
                {data.popular_algorithms?.length > 0 ? (
                  <div className="h-[260px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.popular_algorithms} layout="vertical" margin={{ left: 20 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                        <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                        <YAxis type="category" dataKey="name" width={95} tick={{ fontSize: 11, fill: '#475569' }} />
                        <Tooltip />
                        <Bar dataKey="count" name="Mentions" fill="#7c3aed" radius={[0, 6, 6, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">No algorithm keywords matched in this dataset.</p>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            <Card>
              <CardHeader><CardTitle>Popular Topics</CardTitle></CardHeader>
              <CardContent className="flex flex-wrap gap-1.5">
                {(data.popular_topics || []).map((t) => (
                  <Badge key={t.name} variant="brand">{t.name} ({t.count})</Badge>
                ))}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Common Keywords</CardTitle></CardHeader>
              <CardContent className="flex flex-wrap gap-1.5">
                {(data.common_keywords || []).map((k) => (
                  <Badge key={k.name} variant="neutral">{k.name} ({k.count})</Badge>
                ))}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Top Authors</CardTitle></CardHeader>
              <CardContent>
                {data.author_trends?.length > 0 ? (
                  <ul className="space-y-1.5 text-xs text-slate-700">
                    {data.author_trends.map((a) => (
                      <li key={a.name} className="flex justify-between">
                        <span className="truncate">{a.name}</span>
                        <span className="font-semibold text-slate-900">{a.count}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-500">No author metadata available.</p>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
