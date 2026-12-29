import { useCallback, useEffect, useState } from 'react';
import { BookmarkPlus, SearchCheck, ShieldAlert, Sparkles, Trash2 } from 'lucide-react';
import { fetchLibraryPapers } from '../../services/paperService.js';
import {
  deleteResearchGap,
  fetchResearchGaps,
  runResearchGapValidation,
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

export function ResearchGapValidationPage() {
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
      const [pList, gList] = await Promise.all([
        fetchLibraryPapers({ source_type: 'uploaded', status: 'completed' }),
        fetchResearchGaps(),
      ]);
      setPapers(Array.isArray(pList) ? pList : []);
      const gaps = Array.isArray(gList) ? gList : [];
      setHistory(gaps);
      if (gaps.length > 0 && !active) setActive(gaps[0]);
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
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 6 ? [...prev, id] : prev
    );
  };

  const handleRun = async () => {
    if (selectedIds.length === 0) return;
    setRunning(true);
    setError('');
    setNotice('');
    try {
      const created = await runResearchGapValidation(selectedIds);
      setHistory((prev) => [created, ...prev]);
      setActive(created);
      setNotice('Research gap validation completed.');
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
        item_type: 'gap',
        title: `Gaps: ${(active.papers || []).map((p) => p.title).join(', ')}`.slice(0, 200),
        summary: active.coverage_limitation || '',
        content: active,
        source_route: '/research-gaps',
      });
      setNotice('Saved gap analysis to Saved Research.');
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteResearchGap(id);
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
        <Badge variant="accent">Paper Intelligence · Evidence Review</Badge>
        <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
          Research Gap Validation
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Cross-check limitations across selected papers. Findings distinguish
          evidence-supported gaps from potential gaps requiring wider literature search.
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
            disabled={selectedIds.length === 0 || running}
            onClick={handleRun}
          >
            Validate Gaps ({selectedIds.length})
          </Button>
        </div>
      </div>

      {error && (
        <InfoBanner variant="error" title="Gap validation error">
          {error}
        </InfoBanner>
      )}
      {notice && (
        <InfoBanner variant="success" title="Success">
          {notice}
        </InfoBanner>
      )}

      {loading ? (
        <LoadingState title="Loading gap analyses..." />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
          <Card className="lg:col-span-1">
            <CardHeader>
              <CardTitle>History ({history.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {history.length === 0 ? (
                <p className="text-xs text-slate-500">No gap reports yet.</p>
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
                        {(item.papers || []).map((p) => p.title).join(', ')}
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
                <CardTitle>Identified Gaps &amp; Evidence</CardTitle>
                <CardDescription>
                  Never claimed globally unique without broader literature coverage
                </CardDescription>
              </div>
              {active && (
                <Button variant="secondary" size="sm" icon={BookmarkPlus} onClick={handleSave}>
                  Save
                </Button>
              )}
            </CardHeader>
            <CardContent className="space-y-4">
              {!active ? (
                <EmptyState
                  icon={SearchCheck}
                  title="No gap validation selected"
                  description="Select one or more completed PDFs above to analyze limitations and opportunities."
                />
              ) : (
                <>
                  <InfoBanner variant="warning" title="Coverage limitation" icon={ShieldAlert}>
                    {active.coverage_limitation}
                  </InfoBanner>

                  <div className="space-y-3">
                    {(active.gaps || []).map((gap, idx) => (
                      <div
                        key={idx}
                        className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/40 p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-sm font-semibold text-slate-900">
                            {gap.title}
                          </h3>
                          <div className="flex gap-1.5">
                            <Badge
                              variant={
                                gap.classification === 'evidence_supported_gap'
                                  ? 'success'
                                  : 'warning'
                              }
                            >
                              {gap.classification === 'evidence_supported_gap'
                                ? 'Evidence-Supported Gap'
                                : 'Potential Gap'}
                            </Badge>
                            {gap.confidence && (
                              <Badge variant="neutral">
                                Confidence: {gap.confidence}
                              </Badge>
                            )}
                          </div>
                        </div>
                        <p className="text-xs leading-relaxed text-slate-700">
                          {gap.description}
                        </p>
                        {gap.reason_and_limitations && (
                          <p className="text-xs text-slate-500">
                            <strong>Limitations:</strong> {gap.reason_and_limitations}
                          </p>
                        )}
                        {gap.supporting_references?.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {gap.supporting_references.map((ref, rIdx) => (
                              <Badge key={rIdx} variant="brand">
                                {ref.paper_title}
                                {ref.pages?.length ? ` · p. ${ref.pages.join(', ')}` : ''}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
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
