import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ExternalLink,
  Eye,
  FileSearch,
  Library,
  RefreshCw,
  RotateCw,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  deletePaper,
  fetchLibraryPapers,
  fetchPaperPdfBlob,
  reprocessPaper,
} from '../../services/paperService.js';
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
  Modal,
  Select,
} from '../../components/ui/index.js';

function statusVariant(status) {
  const s = (status || '').toLowerCase();
  if (s === 'completed' || s === 'analyzed') return 'success';
  if (s === 'processing' || s === 'uploaded') return 'brand';
  if (s === 'ocr_required') return 'warning';
  if (s === 'failed') return 'danger';
  return 'neutral';
}

export function MyLibraryPage() {
  const navigate = useNavigate();
  const [papers, setPapers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sourceType, setSourceType] = useState('all');
  const [sort, setSort] = useState('newest');

  const [detailPaper, setDetailPaper] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [busyId, setBusyId] = useState('');

  const loadLibrary = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchLibraryPapers({
        q: search.trim() || undefined,
        status: statusFilter,
        source_type: sourceType,
        sort,
      });
      setPapers(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, sourceType, sort]);

  useEffect(() => {
    loadLibrary();
  }, [loadLibrary]);

  const handleViewPdf = async (paper) => {
    if (paper.source_type === 'discovered' && paper.pdf_url) {
      window.open(paper.pdf_url, '_blank', 'noreferrer');
      return;
    }
    setBusyId(paper.id);
    try {
      const blob = await fetchPaperPdfBlob(paper.id);
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setBusyId('');
    }
  };

  const handleReprocess = async (paper) => {
    setBusyId(paper.id);
    setNotice('');
    setError('');
    try {
      await reprocessPaper(paper.id);
      setNotice(`Re-processing started for "${paper.title}".`);
      await loadLibrary();
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setBusyId('');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    setError('');
    try {
      await deletePaper(deleteTarget.id);
      setNotice(`Deleted "${deleteTarget.title}" and cleaned up stored vectors.`);
      setDeleteTarget(null);
      await loadLibrary();
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Badge variant="brand">Workspace · Private Library</Badge>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            My Library
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Search, inspect, view PDFs, re-process, analyze, or delete papers owned
            by your account.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" icon={RefreshCw} onClick={loadLibrary}>
            Refresh
          </Button>
          <Link to="/upload">
            <Button variant="primary" icon={Upload}>
              Upload Papers
            </Button>
          </Link>
        </div>
      </div>

      {error && (
        <InfoBanner variant="error" title="Library error">
          {error}
        </InfoBanner>
      )}
      {notice && (
        <InfoBanner variant="success" title="Updated">
          {notice}
        </InfoBanner>
      )}

      {/* Filters */}
      <Card>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <Input
            id="lib-search"
            placeholder="Search title, author, filename..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Select
            id="lib-status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: 'all', label: 'All Statuses' },
              { value: 'completed', label: 'Completed' },
              { value: 'processing', label: 'Processing' },
              { value: 'ocr_required', label: 'OCR Required' },
              { value: 'saved', label: 'Saved Metadata' },
              { value: 'failed', label: 'Failed' },
            ]}
          />
          <Select
            id="lib-source"
            value={sourceType}
            onChange={(e) => setSourceType(e.target.value)}
            options={[
              { value: 'all', label: 'Uploaded & Saved' },
              { value: 'uploaded', label: 'Uploaded PDFs Only' },
              { value: 'discovered', label: 'Discovered Only' },
            ]}
          />
          <Select
            id="lib-sort"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            options={[
              { value: 'newest', label: 'Newest First' },
              { value: 'oldest', label: 'Oldest First' },
            ]}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Papers ({papers.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <LoadingState title="Loading your library..." />
          ) : papers.length === 0 ? (
            <EmptyState
              icon={Library}
              title="No papers found"
              description="Upload PDFs or save papers from Discover Papers to populate your library."
              action={
                <div className="flex flex-wrap gap-2">
                  <Link to="/upload">
                    <Button variant="primary" size="sm" icon={Upload}>
                      Upload Papers
                    </Button>
                  </Link>
                  <Link to="/discover">
                    <Button variant="secondary" size="sm">
                      Discover Papers
                    </Button>
                  </Link>
                </div>
              }
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {papers.map((paper) => (
                <li key={paper.id} className="space-y-3 py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => setDetailPaper(paper)}
                        className="text-left text-sm font-semibold text-slate-900 hover:text-brand-700"
                      >
                        {paper.title}
                      </button>
                      <p className="mt-1 text-xs text-slate-500">
                        {paper.file_name} · {paper.uploaded_at}
                        {paper.page_count > 0 ? ` · ${paper.page_count} pages` : ''}
                        {paper.chunk_count > 0 ? ` · ${paper.chunk_count} chunks` : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={statusVariant(paper.status)}>
                        {(paper.status || 'unknown').replace('_', ' ')}
                      </Badge>
                      {paper.has_analysis && <Badge variant="accent">Analyzed</Badge>}
                      <Badge variant="neutral">{paper.source}</Badge>
                    </div>
                  </div>

                  {paper.error_message && (
                    <p className="text-xs text-amber-800">{paper.error_message}</p>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    {(paper.source_type === 'uploaded' || paper.pdf_url) && (
                      <Button
                        variant="secondary"
                        size="sm"
                        icon={paper.source_type === 'uploaded' ? Eye : ExternalLink}
                        loading={busyId === paper.id}
                        onClick={() => handleViewPdf(paper)}
                      >
                        View PDF
                      </Button>
                    )}
                    {paper.source_type === 'uploaded' && paper.status === 'completed' && (
                      <Button
                        variant="subtle"
                        size="sm"
                        icon={FileSearch}
                        onClick={() => navigate(`/analysis?paperId=${paper.id}`)}
                      >
                        Analyze Paper
                      </Button>
                    )}
                    {paper.source_type === 'uploaded' && (
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={RotateCw}
                        loading={busyId === paper.id}
                        onClick={() => handleReprocess(paper)}
                      >
                        Re-index
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={Trash2}
                      className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                      onClick={() => setDeleteTarget(paper)}
                    >
                      Delete
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Detail Modal */}
      <Modal
        open={Boolean(detailPaper)}
        onClose={() => setDetailPaper(null)}
        title={detailPaper?.title || 'Paper Details'}
        description={`${detailPaper?.source || ''} · ${detailPaper?.uploaded_at || ''}`}
      >
        {detailPaper && (
          <div className="space-y-3 text-xs text-slate-600">
            <p>
              <strong>File:</strong> {detailPaper.file_name}
            </p>
            <p>
              <strong>Status:</strong> {detailPaper.status} ·{' '}
              <strong>FAISS Indexed:</strong> {detailPaper.faiss_indexed ? 'Yes' : 'No'}
            </p>
            {detailPaper.authors?.length > 0 && (
              <p>
                <strong>Authors:</strong> {detailPaper.authors.join(', ')}
              </p>
            )}
            {detailPaper.abstract && (
              <p className="max-h-48 overflow-y-auto leading-relaxed">
                {detailPaper.abstract}
              </p>
            )}
            {detailPaper.url && (
              <a
                href={detailPaper.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-brand-600"
              >
                External link <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        )}
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete paper?"
        description="This removes the paper, its stored PDF, extracted chunks, analyses, and FAISS vectors."
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={busyId === deleteTarget?.id}
              onClick={confirmDelete}
            >
              Confirm Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-700">
          Are you sure you want to permanently delete{' '}
          <strong>{deleteTarget?.title}</strong>?
        </p>
      </Modal>
    </div>
  );
}
