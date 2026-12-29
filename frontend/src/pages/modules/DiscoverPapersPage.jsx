import { useState } from 'react';
import {
  BookmarkPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  ExternalLink,
  Filter,
  Search,
} from 'lucide-react';
import {
  saveExternalPaper,
  searchExternalPapers,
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
  Modal,
  Select,
} from '../../components/ui/index.js';

export function DiscoverPapersPage() {
  const [query, setQuery] = useState('');
  const [source, setSource] = useState('all');
  const [sort, setSort] = useState('relevance');
  const [yearFrom, setYearFrom] = useState('');
  const [yearTo, setYearTo] = useState('');
  const [author, setAuthor] = useState('');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [warnings, setWarnings] = useState([]);
  const [results, setResults] = useState([]);
  const [hasSearched, setHasSearched] = useState(false);

  const [savedKeys, setSavedKeys] = useState({});
  const [savingKey, setSavingKey] = useState('');
  const [selectedPaper, setSelectedPaper] = useState(null);

  const runSearch = async (targetPage = 1) => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setError('Enter at least 2 characters to search research papers.');
      return;
    }

    setLoading(true);
    setError('');
    setWarnings([]);
    setPage(targetPage);
    setHasSearched(true);

    try {
      const data = await searchExternalPapers({
        q: trimmed,
        page: targetPage,
        page_size: 10,
        source,
        sort,
        year_from: yearFrom ? Number(yearFrom) : undefined,
        year_to: yearTo ? Number(yearTo) : undefined,
        author: author.trim() || undefined,
      });
      setResults(Array.isArray(data?.results) ? data.results : []);
      setWarnings(Array.isArray(data?.warnings) ? data.warnings : []);
    } catch (err) {
      setError(getApiErrorMessage(err));
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (paper) => {
    const key = paper.external_id || paper.title;
    setSavingKey(key);
    try {
      await saveExternalPaper(paper);
      setSavedKeys((prev) => ({ ...prev, [key]: true }));
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSavingKey('');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
        <Badge variant="brand">Workspace · Literature Discovery</Badge>
        <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
          Discover Papers
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Search real academic papers across <strong>arXiv</strong> and{' '}
          <strong>Semantic Scholar</strong> with automatic deduplication, filters,
          and one-click save to My Library.
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runSearch(1);
          }}
          className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-12"
        >
          <div className="md:col-span-6">
            <Input
              id="discover-query"
              placeholder="Search topic or keywords (e.g., retrieval augmented generation)..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="md:col-span-2">
            <Select
              id="discover-source"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              options={[
                { value: 'all', label: 'All Sources' },
                { value: 'arxiv', label: 'arXiv' },
                { value: 'semantic_scholar', label: 'Semantic Scholar' },
              ]}
            />
          </div>
          <div className="md:col-span-2">
            <Select
              id="discover-sort"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              options={[
                { value: 'relevance', label: 'Relevance' },
                { value: 'year', label: 'Newest Year' },
              ]}
            />
          </div>
          <div className="md:col-span-2">
            <Button
              type="submit"
              variant="primary"
              icon={Search}
              loading={loading}
              className="w-full"
            >
              Search
            </Button>
          </div>
        </form>

        {/* Secondary filters */}
        <div className="mt-3 grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-3">
          <Input
            id="discover-year-from"
            type="number"
            placeholder="Year from (e.g., 2021)"
            value={yearFrom}
            onChange={(e) => setYearFrom(e.target.value)}
          />
          <Input
            id="discover-year-to"
            type="number"
            placeholder="Year to (e.g., 2026)"
            value={yearTo}
            onChange={(e) => setYearTo(e.target.value)}
          />
          <Input
            id="discover-author"
            placeholder="Filter by author name..."
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
          />
        </div>
      </div>

      {error && (
        <InfoBanner variant="error" title="Search error">
          {error}
        </InfoBanner>
      )}
      {warnings.map((w, i) => (
        <InfoBanner key={i} variant="warning" title="Source notice">
          {w}
        </InfoBanner>
      ))}

      {/* Results */}
      <Card>
        <CardHeader>
          <CardTitle>
            {hasSearched ? `Results (${results.length})` : 'Search Results'}
          </CardTitle>
          {hasSearched && (
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                icon={ChevronLeft}
                disabled={page <= 1 || loading}
                onClick={() => runSearch(page - 1)}
              >
                Prev
              </Button>
              <span className="text-xs font-medium text-slate-600">
                Page {page}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={results.length === 0 || loading}
                onClick={() => runSearch(page + 1)}
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}
        </CardHeader>
        <CardContent>
          {loading ? (
            <LoadingState
              title="Searching academic APIs..."
              description="Querying arXiv and Semantic Scholar and removing duplicates."
            />
          ) : !hasSearched ? (
            <EmptyState
              icon={Compass}
              title="Start exploring research papers"
              description="Enter a topic above to search live papers from arXiv and Semantic Scholar."
            />
          ) : results.length === 0 ? (
            <EmptyState
              icon={Filter}
              title="No matching papers found"
              description="Try broader keywords or adjust your year/author filters."
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {results.map((paper) => {
                const key = paper.external_id || paper.title;
                const isSaved = Boolean(savedKeys[key]);
                return (
                  <li key={key} className="space-y-2 py-4 first:pt-0 last:pb-0">
                    <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => setSelectedPaper(paper)}
                          className="text-left text-sm font-semibold text-slate-900 hover:text-brand-700"
                        >
                          {paper.title}
                        </button>
                        <p className="mt-1 text-xs text-slate-500">
                          {(paper.authors || []).slice(0, 5).join(', ') || 'Authors unlisted'}
                          {paper.authors?.length > 5 ? ' et al.' : ''}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        <Badge variant="brand">{paper.source}</Badge>
                        {paper.year && <Badge variant="neutral">{paper.year}</Badge>}
                        {typeof paper.citation_count === 'number' && (
                          <Badge variant="accent">{paper.citation_count} citations</Badge>
                        )}
                      </div>
                    </div>

                    {paper.abstract && (
                      <p className="line-clamp-3 text-xs leading-relaxed text-slate-600">
                        {paper.abstract}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Button
                        variant={isSaved ? 'subtle' : 'secondary'}
                        size="sm"
                        icon={isSaved ? Check : BookmarkPlus}
                        loading={savingKey === key}
                        disabled={isSaved}
                        onClick={() => handleSave(paper)}
                      >
                        {isSaved ? 'Saved' : 'Save to Library'}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setSelectedPaper(paper)}
                      >
                        View Details
                      </Button>
                      {paper.url && (
                        <a
                          href={paper.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-2 text-xs font-medium text-brand-600 hover:text-brand-700"
                        >
                          Source <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                      {paper.pdf_url && (
                        <a
                          href={paper.pdf_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-2 text-xs font-medium text-emerald-700 hover:text-emerald-800"
                        >
                          PDF <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <Modal
        open={Boolean(selectedPaper)}
        onClose={() => setSelectedPaper(null)}
        title={selectedPaper?.title || 'Paper Details'}
        description={`${selectedPaper?.source || ''} · ${selectedPaper?.venue || ''} ${selectedPaper?.year ? `(${selectedPaper.year})` : ''}`}
      >
        {selectedPaper && (
          <div className="space-y-3 text-sm text-slate-700">
            <p className="text-xs text-slate-500">
              <strong>Authors:</strong>{' '}
              {(selectedPaper.authors || []).join(', ') || 'Unlisted'}
            </p>
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                Abstract
              </p>
              <p className="max-h-60 overflow-y-auto text-xs leading-relaxed text-slate-700">
                {selectedPaper.abstract || 'No abstract available from source API.'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 pt-2">
              {selectedPaper.url && (
                <a href={selectedPaper.url} target="_blank" rel="noreferrer">
                  <Button variant="primary" size="sm" icon={ExternalLink}>
                    Open Paper Page
                  </Button>
                </a>
              )}
              {selectedPaper.pdf_url && (
                <a href={selectedPaper.pdf_url} target="_blank" rel="noreferrer">
                  <Button variant="secondary" size="sm" icon={ExternalLink}>
                    Open PDF
                  </Button>
                </a>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
