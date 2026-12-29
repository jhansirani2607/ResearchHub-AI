import { useCallback, useEffect, useState } from 'react';
import { BookmarkPlus, GitCompareArrows, Sparkles, Trash2 } from 'lucide-react';
import { fetchLibraryPapers } from '../../services/paperService.js';
import {
  deleteComparison,
  fetchComparisons,
  runPaperComparison,
  saveResearchItem,
} from '../../services/researchService.js';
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
  LoadingState,
} from '../../components/ui/index.js';

export function ComparePapersPage() {
  const [papers, setPapers] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [history, setHistory] = useState([]);
  const [active, setActive] = useState(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [pList, cList] = await Promise.all([
        fetchLibraryPapers({ source_type: 'uploaded', status: 'completed' }),
        fetchComparisons(),
      ]);
      setPapers(Array.isArray(pList) ? pList : []);
      const comps = Array.isArray(cList) ? cList : [];
      setHistory(comps);
      if (comps.length > 0 && !active) setActive(comps[0]);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [active]);

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggle = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 5 ? [...prev, id] : prev
    );
  };

  const handleRun = async () => {
    if (selectedIds.length < 2) return;
    setRunning(true);
    setError('');
    setNotice('');
    try {
      const created = await runPaperComparison(selectedIds);
      setHistory((prev) => [created, ...prev]);
      setActive(created);
      setNotice('Comparison completed and saved.');
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setRunning(false);
    }
  };

  const handleSave = async () => {
    if (!active) return;
    try {
      await saveResearchItem({
        item_type: 'comparison',
        title: `Comparison: ${(active.papers || []).map((p) => p.title).join(' vs ')}`.slice(0, 200),
        summary: (active.summary_explanation || '').slice(0, 260),
        content: active,
        source_route: '/compare',
      });
      setNotice('Saved comparison to Saved Research.');
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteComparison(id);
      const next = history.filter((item) => item.id !== id);
      setHistory(next);
      if (active?.id === id) setActive(next[0] || null);
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
        <Badge variant="accent">Paper Intelligence · Multi-Paper</Badge>
        <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
          Compare Papers
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Select 2 to 5 completed uploaded papers to compare objectives,
          methodologies, datasets, metrics, results, and limitations side by side.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {papers.map((paper) => (
            <label
              key={paper.id}
              className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs hover:bg-brand-50/50"
            >
              <input
                type="checkbox"
                checked={selectedIds.includes(paper.id)}
                onChange={() => toggle(paper.id)}
                className="rounded border-slate-300 text-brand-600"
              />
              <span className="truncate font-medium text-slate-800">
                {paper.title}
              </span>
            </label>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-slate-500">
            Selected: {selectedIds.length} paper(s) (minimum 2 required)
          </span>
          <Button
            variant="primary"
            icon={Sparkles}
            loading={running}
            disabled={selectedIds.length < 2 || running}
            onClick={handleRun}
          >
            Compare Selected
          </Button>
        </div>
      </div>

      {error && (
        <InfoBanner variant="error" title="Comparison error">
          {error}
        </InfoBanner>
      )}
      {notice && (
        <InfoBanner variant="success" title="Success">
          {notice}
        </InfoBanner>
      )}

      {loading ? (
        <LoadingState title="Loading comparisons..." />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
          <Card className="lg:col-span-1">
            <CardHeader>
              <CardTitle>Saved ({history.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {history.length === 0 ? (
                <p className="text-xs text-slate-500">No comparisons yet.</p>
              ) : (
                history.map((item) => (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-3 ${
                      active?.id === item.id
                        ? 'border-brand-300 bg-brand-50/70'
                        : 'border-slate-100 bg-slate-50/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActive(item)}
                      className="w-full text-left"
                    >
                      <p className="line-clamp-2 text-xs font-semibold text-slate-900">
                        {(item.papers || []).map((p) => p.title).join(' vs ')}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {item.created_at}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      className="mt-1 inline-flex items-center gap-1 text-[11px] text-rose-600"
                    >
                      <Trash2 className="h-3 w-3" /> Delete
                    </button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-3">
            <CardHeader>
              <div>
                <CardTitle>Side-by-Side Comparison</CardTitle>
                <CardDescription>
                  {active
                    ? (active.papers || []).map((p) => p.title).join(' · ')
                    : 'Run a comparison to view structured table and synthesis'}
                </CardDescription>
              </div>
              {active && (
                <Button variant="secondary" size="sm" icon={BookmarkPlus} onClick={handleSave}>
                  Save
                </Button>
              )}
            </CardHeader>
            <CardContent className="space-y-5">
              {!active ? (
                <EmptyState
                  icon={GitCompareArrows}
                  title="No comparison selected"
                  description="Select at least 2 uploaded PDFs above and click Compare Selected."
                />
              ) : (
                <>
                  {active.summary_explanation && (
                    <div className="rounded-xl border border-brand-100 bg-brand-50/50 p-4 text-sm leading-relaxed text-slate-800">
                      {active.summary_explanation}
                    </div>
                  )}

                  <div className="overflow-x-auto scrollbar-thin">
                    <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50">
                          <th className="px-3 py-2.5 font-semibold text-slate-600">
                            Dimension
                          </th>
                          {(active.papers || []).map((p) => (
                            <th key={p.id} className="px-3 py-2.5 font-semibold text-slate-800">
                              {p.title}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(active.table || []).map((row, idx) => (
                          <tr key={row.dimension_key || idx}>
                            <td className="px-3 py-3 align-top font-semibold text-slate-700">
                              {row.dimension}
                            </td>
                            {(active.papers || []).map((p) => {
                              const entry = (row.entries || []).find((e) =>
                                (e.paper_title || '').toLowerCase().includes(p.title.toLowerCase().slice(0, 12))
                              ) || (row.entries || [])[(active.papers || []).indexOf(p)];
                              return (
                                <td key={p.id} className="px-3 py-3 align-top leading-relaxed text-slate-600">
                                  {entry?.value || '—'}
                                  {entry?.pages?.length > 0 && (
                                    <span className="ml-1 inline-block text-[10px] font-medium text-brand-600">
                                      [p. {entry.pages.join(', ')}]
                                    </span>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
