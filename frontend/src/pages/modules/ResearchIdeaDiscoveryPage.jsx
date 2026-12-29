import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookmarkPlus, Lightbulb, Sparkles, Trash2, Wrench } from 'lucide-react';
import {
  deleteResearchIdeas,
  fetchResearchIdeas,
  generateResearchIdeas,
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

export function ResearchIdeaDiscoveryPage() {
  const navigate = useNavigate();
  const [topic, setTopic] = useState('');
  const [notes, setNotes] = useState('');
  const [history, setHistory] = useState([]);
  const [active, setActive] = useState(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchResearchIdeas();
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
    loadHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (topic.trim().length < 3) return;
    setGenerating(true);
    setError('');
    setNotice('');
    try {
      const created = await generateResearchIdeas({
        topic: topic.trim(),
        context_notes: notes.trim(),
      });
      setHistory((prev) => [created, ...prev]);
      setActive(created);
      setTopic('');
      setNotes('');
      setNotice('Research idea suggestions generated.');
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setGenerating(false);
    }
  };

  const saveSingleIdea = async (idea) => {
    try {
      await saveResearchItem({
        item_type: 'idea',
        title: idea.title,
        summary: idea.motivation || idea.problem_statement || '',
        content: idea,
        source_route: '/research-ideas',
      });
      setNotice(`Saved idea "${idea.title}".`);
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteResearchIdeas(id);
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
        <Badge variant="accent">Research Discovery · AI Suggestions</Badge>
        <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
          Research Idea Discovery
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Enter a topic to explore candidate research directions, motivations,
          contributions, and challenges. All ideas are clearly labeled as
          suggestions requiring literature verification.
        </p>

        <form onSubmit={handleGenerate} className="mt-4 space-y-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="md:col-span-2">
              <Input
                id="idea-topic"
                label="Research topic"
                placeholder="e.g., Hallucination reduction in biomedical RAG systems"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                required
              />
            </div>
            <div className="flex items-end">
              <Button
                type="submit"
                variant="primary"
                icon={Sparkles}
                loading={generating}
                disabled={topic.trim().length < 3 || generating}
                className="w-full"
              >
                Generate Ideas
              </Button>
            </div>
          </div>
          <Input
            id="idea-notes"
            label="Optional constraints or focus"
            placeholder="e.g., CPU-friendly dataset, B.Tech final-year scope"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </form>
      </div>

      {error && (
        <InfoBanner variant="error" title="Generation error">
          {error}
        </InfoBanner>
      )}
      {notice && (
        <InfoBanner variant="success" title="Success">
          {notice}
        </InfoBanner>
      )}

      {loading ? (
        <LoadingState title="Loading saved ideas..." />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
          <Card className="lg:col-span-1">
            <CardHeader>
              <CardTitle>History ({history.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {history.length === 0 ? (
                <p className="text-xs text-slate-500">No idea sets yet.</p>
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
                        {item.topic}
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
              <CardTitle>{active?.topic || 'Generated Ideas'}</CardTitle>
              <Badge variant="warning">AI Suggestions · Verify Novelty</Badge>
            </CardHeader>
            <CardContent className="space-y-4">
              {!active ? (
                <EmptyState
                  icon={Lightbulb}
                  title="No research ideas yet"
                  description="Enter a research topic above to generate structured candidate directions."
                />
              ) : (
                <>
                  <InfoBanner variant="warning" title="Verification required">
                    {active.verification_notice}
                  </InfoBanner>

                  {active.research_directions?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {active.research_directions.map((dir, i) => (
                        <Badge key={i} variant="brand">
                          {dir}
                        </Badge>
                      ))}
                    </div>
                  )}

                  <div className="space-y-4">
                    {(active.ideas || []).map((idea, idx) => (
                      <div
                        key={idx}
                        className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/40 p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <h3 className="text-sm font-semibold text-slate-900">
                            {idea.title}
                          </h3>
                          <div className="flex gap-1.5">
                            <Button
                              variant="secondary"
                              size="sm"
                              icon={BookmarkPlus}
                              onClick={() => saveSingleIdea(idea)}
                            >
                              Save
                            </Button>
                            <Button
                              variant="subtle"
                              size="sm"
                              icon={Wrench}
                              onClick={() =>
                                navigate('/methodology', {
                                  state: {
                                    ideaTitle: idea.title,
                                    ideaDescription: idea.problem_statement || idea.motivation,
                                  },
                                })
                              }
                            >
                              Evaluate
                            </Button>
                          </div>
                        </div>
                        <p className="text-xs text-slate-700">
                          <strong>Motivation:</strong> {idea.motivation}
                        </p>
                        <p className="text-xs text-slate-700">
                          <strong>Problem:</strong> {idea.problem_statement}
                        </p>
                        {idea.proposed_contributions?.length > 0 && (
                          <p className="text-xs text-slate-600">
                            <strong>Contributions:</strong>{' '}
                            {idea.proposed_contributions.join(' · ')}
                          </p>
                        )}
                        {idea.challenges?.length > 0 && (
                          <p className="text-xs text-slate-600">
                            <strong>Challenges:</strong> {idea.challenges.join(' · ')}
                          </p>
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
