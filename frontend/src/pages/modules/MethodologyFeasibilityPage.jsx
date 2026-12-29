import { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { BookmarkPlus, Sparkles, Trash2, Wrench } from 'lucide-react';
import {
  deleteMethodologyReport,
  fetchMethodologyReports,
  generateMethodologyReport,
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
  Input,
  LoadingState,
} from '../../components/ui/index.js';

export function MethodologyFeasibilityPage() {
  const location = useLocation();
  const [ideaTitle, setIdeaTitle] = useState(location.state?.ideaTitle || '');
  const [ideaDescription, setIdeaDescription] = useState(
    location.state?.ideaDescription || ''
  );
  const [history, setHistory] = useState([]);
  const [active, setActive] = useState(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchMethodologyReports();
      const rows = Array.isArray(data) ? data : [];
      setHistory(rows);
      if (rows.length > 0 && !active) setActive(rows[0]);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [active]);

  useEffect(() => {
    loadReports();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (ideaTitle.trim().length < 3) return;
    setRunning(true);
    setError('');
    setNotice('');
    try {
      const created = await generateMethodologyReport({
        idea_title: ideaTitle.trim(),
        idea_description: ideaDescription.trim(),
      });
      setHistory((prev) => [created, ...prev]);
      setActive(created);
      setNotice('Methodology & feasibility report generated.');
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
        item_type: 'methodology',
        title: `Methodology: ${active.idea_title}`,
        summary: (active.feasibility_analysis || '').slice(0, 260),
        content: active,
        source_route: '/methodology',
      });
      setNotice('Saved methodology report.');
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteMethodologyReport(id);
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
        <Badge variant="accent">Research Discovery · Planning</Badge>
        <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
          Methodology &amp; Feasibility
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Evaluate an idea with recommended algorithms, public datasets, tools,
          difficulty estimate, resources, and a step-by-step implementation roadmap.
        </p>

        <form onSubmit={handleGenerate} className="mt-4 space-y-3">
          <Input
            id="meth-title"
            label="Selected research idea title"
            placeholder="e.g., Lightweight Citation-Aware RAG for Academic PDFs"
            value={ideaTitle}
            onChange={(e) => setIdeaTitle(e.target.value)}
            required
          />
          <textarea
            rows={3}
            placeholder="Brief description of the idea, target dataset, or constraints..."
            value={ideaDescription}
            onChange={(e) => setIdeaDescription(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-300 focus:outline-none"
          />
          <div className="flex justify-end">
            <Button
              type="submit"
              variant="primary"
              icon={Sparkles}
              loading={running}
              disabled={ideaTitle.trim().length < 3 || running}
            >
              Generate Feasibility Report
            </Button>
          </div>
        </form>
      </div>

      {error && (
        <InfoBanner variant="error" title="Report error">
          {error}
        </InfoBanner>
      )}
      {notice && (
        <InfoBanner variant="success" title="Success">
          {notice}
        </InfoBanner>
      )}

      {loading ? (
        <LoadingState title="Loading methodology reports..." />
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
                        {item.idea_title}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {item.difficulty}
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
              <CardTitle>{active?.idea_title || 'Feasibility Report'}</CardTitle>
              {active && (
                <div className="flex items-center gap-2">
                  <Badge variant="brand">Difficulty: {active.difficulty}</Badge>
                  <Button variant="secondary" size="sm" icon={BookmarkPlus} onClick={handleSave}>
                    Save
                  </Button>
                </div>
              )}
            </CardHeader>
            <CardContent className="space-y-5">
              {!active ? (
                <EmptyState
                  icon={Wrench}
                  title="No report selected"
                  description="Enter a research idea above to build an implementation roadmap."
                />
              ) : (
                <>
                  <p className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 text-sm text-slate-700">
                    {active.feasibility_analysis}
                  </p>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="rounded-xl border border-slate-200 p-4">
                      <h3 className="mb-2 text-xs font-semibold uppercase text-slate-500">
                        Recommended Algorithms
                      </h3>
                      <ul className="space-y-2 text-xs text-slate-700">
                        {(active.recommended_algorithms || []).map((a, i) => (
                          <li key={i}>
                            <strong>{a.name}:</strong> {a.why}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="rounded-xl border border-slate-200 p-4">
                      <h3 className="mb-2 text-xs font-semibold uppercase text-slate-500">
                        Public Datasets
                      </h3>
                      <ul className="space-y-2 text-xs text-slate-700">
                        {(active.public_datasets || []).map((d, i) => (
                          <li key={i}>
                            <strong>{d.name}:</strong> {d.purpose}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {active.tools_and_technologies?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {active.tools_and_technologies.map((tool, i) => (
                        <Badge key={i} variant="neutral">
                          {tool}
                        </Badge>
                      ))}
                    </div>
                  )}

                  {active.roadmap?.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold uppercase text-slate-500">
                        Implementation Roadmap
                      </h3>
                      <ol className="space-y-2">
                        {active.roadmap.map((step, i) => (
                          <li
                            key={i}
                            className="rounded-xl border border-slate-200 bg-white p-3 text-xs"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-slate-900">
                                Step {step.step || i + 1}: {step.phase}
                              </span>
                              {step.estimated_duration && (
                                <Badge variant="accent">{step.estimated_duration}</Badge>
                              )}
                            </div>
                            <p className="mt-1 text-slate-600">{step.tasks}</p>
                          </li>
                        ))}
                      </ol>
                    </div>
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
