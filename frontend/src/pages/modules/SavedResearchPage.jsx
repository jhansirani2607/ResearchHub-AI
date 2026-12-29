import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookmarkCheck, Trash2 } from 'lucide-react';
import {
  deleteSavedResearch,
  fetchSavedResearch,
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

export function SavedResearchPage() {
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState('');
  const [itemType, setItemType] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [viewItem, setViewItem] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadItems = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchSavedResearch({
        q: search.trim() || undefined,
        item_type: itemType,
      });
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, itemType]);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteSavedResearch(deleteTarget.id);
      setDeleteTarget(null);
      await loadItems();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
        <Badge variant="brand">Research Planning · Saved Insights</Badge>
        <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
          Saved Research
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Search, filter, reopen, and manage your saved summaries, gaps,
          comparisons, contradictions, ideas, methodologies, and proposals.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="md:col-span-2">
            <Input
              id="saved-search"
              placeholder="Search saved research..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select
            id="saved-type"
            value={itemType}
            onChange={(e) => setItemType(e.target.value)}
            options={[
              { value: 'all', label: 'All Types' },
              { value: 'summary', label: 'Paper Summaries' },
              { value: 'gap', label: 'Research Gaps' },
              { value: 'comparison', label: 'Comparisons' },
              { value: 'contradiction', label: 'Contradictions' },
              { value: 'idea', label: 'Research Ideas' },
              { value: 'methodology', label: 'Methodologies' },
              { value: 'proposal', label: 'Proposals' },
            ]}
          />
        </div>
      </div>

      {error && (
        <InfoBanner variant="error" title="Error">
          {error}
        </InfoBanner>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Saved Items ({items.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <LoadingState title="Loading saved research..." />
          ) : items.length === 0 ? (
            <EmptyState
              icon={BookmarkCheck}
              title="No saved research yet"
              description="Use the Save buttons in Analysis, Compare, Gaps, Ideas, or Methodology to collect insights here."
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {items.map((item) => (
                <li key={item.id} className="space-y-2 py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => setViewItem(item)}
                        className="text-left text-sm font-semibold text-slate-900 hover:text-brand-700"
                      >
                        {item.title}
                      </button>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-600">
                        {item.summary}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="accent">{item.item_type}</Badge>
                      <span className="text-[11px] text-slate-400">{item.created_at}</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button variant="secondary" size="sm" onClick={() => setViewItem(item)}>
                      View Details
                    </Button>
                    {item.source_route && (
                      <Link to={item.source_route}>
                        <Button variant="ghost" size="sm" icon={ArrowRight}>
                          Open Module
                        </Button>
                      </Link>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={Trash2}
                      className="text-rose-600 hover:bg-rose-50"
                      onClick={() => setDeleteTarget(item)}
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

      <Modal
        open={Boolean(viewItem)}
        onClose={() => setViewItem(null)}
        title={viewItem?.title || 'Saved Item'}
        description={`${viewItem?.item_type || ''} · ${viewItem?.created_at || ''}`}
      >
        {viewItem && (
          <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
            {JSON.stringify(viewItem.content || viewItem.summary, null, 2)}
          </pre>
        )}
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete saved item?"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" size="sm" onClick={confirmDelete}>
              Confirm Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-700">
          Remove <strong>{deleteTarget?.title}</strong> from Saved Research?
        </p>
      </Modal>
    </div>
  );
}
