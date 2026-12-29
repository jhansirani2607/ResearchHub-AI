import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BookmarkPlus,
  FileSearch,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { fetchLibraryPapers } from '../../services/paperService.js';
import {
  deleteAnalysis,
  fetchAnalyses,
  runPaperAnalysis,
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
  Select,
} from '../../components/ui/index.js';

export function PaperAnalysisPage() {
  const [searchParams] = useSearchParams();
  const [papers, setPapers] = useState([]);
  const [analyses, setAnalyses] = useState([]);
  const [selectedPaperId, setSelectedPaperId] = useState(
    searchParams.get('paperId') || ''
  );
  const [activeAnalysis, setActiveAnalysis] = useState(null);

  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [paperList, analysisList] = await Promise.all([
        fetchLibraryPapers({ source_type: 'uploaded', status: 'completed' }),
        fetchAnalyses(),
      ]);
      const pList = Array.isArray(paperList) ? paperList : [];
      const aList = Array.isArray(analysisList) ? analysisList : [];
      setPapers(pList);
      setAnalyses(aList);
      if (!selectedPaperId && pList.length > 0) {
        setSelectedPaperId(pList[0].id);
      }
      if (!activeAnalysis && aList.length > 0) {
        setActiveAnalysis(aList[0]);
      }
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [selectedPaperId, activeAnalysis]);

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleRun = async () => {
    if (!selectedPaperId) return;
    setRunning(true);
    setError('');
    setNotice('');
    try {
      const created = await runPaperAnalysis(selectedPaperId);
      setAnalyses((prev) => [created, ...prev]);
      setActiveAnalysis(created);
      setNotice('Structured 10-section analysis completed and saved.');
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setRunning(false);
    }
  };

  const handleSave = async () => {
    if (!activeAnalysis) return;
    setSaving(true);
    try {
      await saveResearchItem({
        item_type: 'summary',
        title: `Analysis: ${activeAnalysis.paper_title}`,
        summary:
          activeAnalysis.sections?.abstract_summary?.content?.slice(0, 260) || '',
        content: activeAnalysis,
        source_route: '/analysis',
      });
      setNotice('Saved analysis to Saved Research.');
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteAnalysis(id);
      const next = analyses.filter((a) => a.id !== id);
      setAnalyses(next);
      if (activeAnalysis?.id === id) setActiveAnalysis(next[0] || null);
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
        <Badge variant="accent">Paper Intelligence · Gemini</Badge>
        <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
          Paper Analysis
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Generate a structured 10-section breakdown directly from extracted PDF
          pages with source references.
        </p>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <Select
              id="analysis-paper"
              label="Select uploaded PDF paper"
              value={selectedPaperId}
              onChange={(e) => setSelectedPaperId(e.target.value)}
              options={
                papers.length > 0
                  ? papers.map((p) => ({
                      value: p.id,
                      label: `${p.title} (${p.page_count} pages)`,
                    }))
                  : [{ value: '', label: 'No completed PDFs available yet' }]
              }
            />
          </div>
          <Button
            variant="primary"
            icon={Sparkles}
            loading={running}
            disabled={!selectedPaperId || running}
            onClick={handleRun}
          >
            Analyze Paper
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
        <LoadingState title="Loading analyses..." />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
          {/* Saved analyses sidebar */}
          <Card className="lg:col-span-1">
            <CardHeader>
              <CardTitle>History ({analyses.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {analyses.length === 0 ? (
                <p className="text-xs text-slate-500">No analyses yet.</p>
              ) : (
                analyses.map((item) => (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-3 transition-colors ${
                      activeAnalysis?.id === item.id
                        ? 'border-brand-300 bg-brand-50/70'
                        : 'border-slate-100 bg-slate-50/60 hover:bg-slate-100'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveAnalysis(item)}
                      className="w-full text-left"
                    >
                      <p className="truncate text-xs font-semibold text-slate-900">
                        {item.paper_title}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {item.created_at}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-rose-600 hover:underline"
                    >
                      <Trash2 className="h-3 w-3" /> Delete
                    </button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          {/* Structured 10-section view */}
          <Card className="lg:col-span-3">
            <CardHeader>
              <div>
                <CardTitle>
                  {activeAnalysis?.paper_title || 'Structured Analysis'}
                </CardTitle>
                <CardDescription>
                  {activeAnalysis?.evidence_note ||
                    'Select a paper and click Analyze Paper.'}
                </CardDescription>
              </div>
              {activeAnalysis && (
                <Button
                  variant="secondary"
                  size="sm"
                  icon={BookmarkPlus}
                  loading={saving}
                  onClick={handleSave}
                >
                  Save to Research
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {!activeAnalysis ? (
                <EmptyState
                  icon={FileSearch}
                  title="No analysis selected"
                  description="Upload a text-based PDF first, then click Analyze Paper to generate all 10 structured sections."
                />
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {Object.entries(activeAnalysis.sections || {}).map(
                    ([key, section]) => (
                      <div
                        key={key}
                        className="rounded-xl border border-slate-200/80 bg-slate-50/40 p-4"
                      >
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                            {section.label || key}
                          </h3>
                          {section.pages?.length > 0 && (
                            <Badge variant="brand">
                              p. {section.pages.join(', ')}
                            </Badge>
                          )}
                        </div>
                        <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">
                          {section.content}
                        </p>
                      </div>
                    )
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
