import { useCallback, useEffect, useState } from 'react';
import { BookmarkPlus, Scale, Sparkles, Trash2 } from 'lucide-react';
import { fetchLibraryPapers } from '../../services/paperService.js';
import {
  deleteContradiction,
  fetchContradictions,
  runContradictionAnalysis,
  saveResearchItem,
} from '../../services/researchService.js';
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
  LoadingState,
} from '../../components/ui/index.js';

export function ContradictionAnalysisPage() {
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
        fetchContradictions(),
      ]);
      setPapers(Array.isArray(pList) ? pList : []);
      const rows = Array.isArray(cList) ? cList : [];
      setHistory(rows);
      if (rows.length > 0 && !active) setActive(rows[0]);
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
      const created = await runContradictionAnalysis(selectedIds);
      setHistory((prev) => [created, ...prev]);
      setActive(created);
      setNotice('Contradiction analysis completed.');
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
        item_type: 'contradiction',
        title: `Contradictions: ${(active.papers || []).map((p) => p.title).join(' vs ')}`.slice(0, 200),
        summary: (active.overall_note || '').slice(0, 260),
        content: active,
        source_route: '/contradictions',
      });
      setNotice('Saved contradiction analysis.');
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteContradiction(id);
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
        <Badge variant="accent">Paper Intelligence · Conflict Detection</Badge>
        <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
          Contradiction Analysis
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Compare findings across 2+ papers to distinguish direct contradictions
          from differences caused by datasets, metrics, or experimental setups.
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

        <div className="mt-4 flex justify-end">
          <Button
            variant="primary"
            icon={Sparkles}
            loading={running}
            disabled={selectedIds.length < 2 || running}
            onClick={handleRun}
          >
            Analyze Contradictions
          </Button>
        </div>
      </div>

      {error && (
        <InfoBanner variant="error" title="Analysis error">
          {error}
        </InfoBanner>
      )}
      {notice && (
        <InfoBanner variant="success" title="Success">
          {notice}
        </InfoBanner>
      )}

      {loading ? (
        <LoadingState title="Loading contradiction reports..." />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
          <Card className="lg:col-span-1">
            <CardHeader>
              <CardTitle>History ({history.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {history.length === 0 ? (
                <p className="text-xs text-slate-500">No reports yet.</p>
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
              <CardTitle>Detected Findings</CardTitle>
              {active && (
                <Button variant="secondary" size="sm" icon={BookmarkPlus} onClick={handleSave}>
                  Save
                </Button>
              )}
            </CardHeader>
            <CardContent className="space-y-4">
              {!active ? (
                <EmptyState
                  icon={Scale}
                  title="No report selected"
                  description="Select at least 2 completed PDFs above to inspect conflicting findings."
                />
              ) : (
                <>
                  {active.overall_note && (
                    <InfoBanner variant="info" title="Overall assessment">
                      {active.overall_note}
                    </InfoBanner>
                  )}

                  {active.findings?.length === 0 ? (
                    <p className="text-sm text-slate-600">
                      No direct contradictions were detected between the selected papers.
                    </p>
                  ) : (
                    active.findings.map((f, idx) => (
                      <div key={idx} className="space-y-3 rounded-xl border border-slate-200 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-sm font-semibold text-slate-900">{f.topic}</h3>
                          <Badge
                            variant={f.type === 'direct_contradiction' ? 'danger' : 'warning'}
                          >
                            {f.type === 'direct_contradiction'
                              ? 'Direct Contradiction'
                              : 'Experimental Difference'}
                          </Badge>
                        </div>
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                          <div className="rounded-lg bg-slate-50 p-3 text-xs">
                            <p className="font-semibold text-slate-800">
                              {f.paper_a?.title}{' '}
                              {f.paper_a?.pages?.length ? `(p. ${f.paper_a.pages.join(', ')})` : ''}
                            </p>
                            <p className="mt-1 text-slate-600">{f.paper_a?.evidence}</p>
                          </div>
                          <div className="rounded-lg bg-slate-50 p-3 text-xs">
                            <p className="font-semibold text-slate-800">
                              {f.paper_b?.title}{' '}
                              {f.paper_b?.pages?.length ? `(p. ${f.paper_b.pages.join(', ')})` : ''}
                            </p>
                            <p className="mt-1 text-slate-600">{f.paper_b?.evidence}</p>
                          </div>
                        </div>
                        {f.possible_reasons && (
                          <p className="text-xs text-slate-600">
                            <strong>Possible reasons:</strong> {f.possible_reasons}
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
