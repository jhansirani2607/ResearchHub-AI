import { useCallback, useEffect, useState } from 'react';
import {
  Download,
  FileText,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  deleteProposal,
  exportProposalBlob,
  fetchProposals,
  generateProposal,
  updateProposal,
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

const FIELDS = [
  ['title', 'Title'],
  ['abstract', 'Abstract'],
  ['problem_statement', 'Problem Statement'],
  ['research_objectives', 'Research Objectives'],
  ['literature_review', 'Literature Review'],
  ['proposed_methodology', 'Proposed Methodology'],
  ['expected_outcomes', 'Expected Outcomes'],
  ['references', 'References'],
];

export function ProposalGenerationPage() {
  const [topic, setTopic] = useState('');
  const [notes, setNotes] = useState('');
  const [proposals, setProposals] = useState([]);
  const [draft, setDraft] = useState(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadProposals = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchProposals();
      const rows = Array.isArray(data) ? data : [];
      setProposals(rows);
      if (rows.length > 0 && !draft) setDraft(rows[0]);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [draft]);

  useEffect(() => {
    loadProposals();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (topic.trim().length < 3) return;
    setGenerating(true);
    setError('');
    setNotice('');
    try {
      const created = await generateProposal({
        topic: topic.trim(),
        additional_notes: notes.trim(),
      });
      setProposals((prev) => [created, ...prev]);
      setDraft(created);
      setTopic('');
      setNotes('');
      setNotice('Proposal draft generated. You can edit every section below.');
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveDraft = async () => {
    if (!draft) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const updated = await updateProposal(draft.id, {
        title: draft.title,
        abstract: draft.abstract,
        problem_statement: draft.problem_statement,
        research_objectives: draft.research_objectives,
        literature_review: draft.literature_review,
        proposed_methodology: draft.proposed_methodology,
        expected_outcomes: draft.expected_outcomes,
        references: draft.references,
      });
      setDraft(updated);
      setProposals((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      setNotice('Proposal draft saved.');
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleExport = async (format) => {
    if (!draft) return;
    setExporting(format);
    setError('');
    try {
      const response = await exportProposalBlob(draft.id, format);
      const url = URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${(draft.title || 'proposal').slice(0, 32).replace(/[^a-zA-Z0-9_-]/g, '_')}.${format}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setExporting('');
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteProposal(id);
      const next = proposals.filter((p) => p.id !== id);
      setProposals(next);
      if (draft?.id === id) setDraft(next[0] || null);
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
        <Badge variant="brand">Research Planning · PDF &amp; DOCX Export</Badge>
        <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
          Proposal Generation
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Generate editable academic research proposal drafts grounded in your
          library, save changes to MongoDB, and export to PDF or DOCX.
        </p>

        <form onSubmit={handleGenerate} className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="md:col-span-5">
            <Input
              id="prop-topic"
              placeholder="Proposal topic..."
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              required
            />
          </div>
          <div className="md:col-span-4">
            <Input
              id="prop-notes"
              placeholder="Optional scope/notes..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <div className="md:col-span-3">
            <Button
              type="submit"
              variant="primary"
              icon={Sparkles}
              loading={generating}
              disabled={topic.trim().length < 3 || generating}
              className="w-full"
            >
              Generate Draft
            </Button>
          </div>
        </form>
      </div>

      {error && (
        <InfoBanner variant="error" title="Proposal error">
          {error}
        </InfoBanner>
      )}
      {notice && (
        <InfoBanner variant="success" title="Saved">
          {notice}
        </InfoBanner>
      )}

      {loading ? (
        <LoadingState title="Loading proposals..." />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
          <Card className="lg:col-span-1">
            <CardHeader>
              <CardTitle>Drafts ({proposals.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {proposals.length === 0 ? (
                <p className="text-xs text-slate-500">No proposal drafts yet.</p>
              ) : (
                proposals.map((p) => (
                  <div
                    key={p.id}
                    className={`rounded-xl border p-3 ${
                      draft?.id === p.id
                        ? 'border-brand-300 bg-brand-50/70'
                        : 'border-slate-100 bg-slate-50/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setDraft(p)}
                      className="w-full text-left"
                    >
                      <p className="line-clamp-2 text-xs font-semibold text-slate-900">
                        {p.title}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {p.updated_at}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(p.id)}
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
              <CardTitle>Editable Proposal Draft</CardTitle>
              {draft && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={Save}
                    loading={saving}
                    onClick={handleSaveDraft}
                  >
                    Save Draft
                  </Button>
                  <Button
                    variant="subtle"
                    size="sm"
                    icon={Download}
                    loading={exporting === 'pdf'}
                    onClick={() => handleExport('pdf')}
                  >
                    PDF
                  </Button>
                  <Button
                    variant="subtle"
                    size="sm"
                    icon={Download}
                    loading={exporting === 'docx'}
                    onClick={() => handleExport('docx')}
                  >
                    DOCX
                  </Button>
                </div>
              )}
            </CardHeader>
            <CardContent className="space-y-4">
              {!draft ? (
                <EmptyState
                  icon={FileText}
                  title="No proposal selected"
                  description="Enter a topic above to generate an editable 8-section proposal draft."
                />
              ) : (
                FIELDS.map(([key, label]) => (
                  <div key={key} className="space-y-1">
                    <label
                      htmlFor={`draft-${key}`}
                      className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
                    >
                      {label}
                    </label>
                    {key === 'title' ? (
                      <input
                        id={`draft-${key}`}
                        type="text"
                        value={draft[key] || ''}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, [key]: e.target.value }))
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:border-slate-300 focus:outline-none"
                      />
                    ) : (
                      <textarea
                        id={`draft-${key}`}
                        rows={4}
                        value={draft[key] || ''}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, [key]: e.target.value }))
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm leading-relaxed text-slate-800 focus:border-slate-300 focus:outline-none"
                      />
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
