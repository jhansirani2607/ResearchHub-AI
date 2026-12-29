import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileSearch, Network, RefreshCw } from 'lucide-react';
import { fetchKnowledgeGraph } from '../../services/researchService.js';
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

export function ResearchKnowledgeGraphPage() {
  const navigate = useNavigate();
  const [graph, setGraph] = useState({ nodes: [], edges: [] });
  const [selectedNodeId, setSelectedNodeId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadGraph = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchKnowledgeGraph();
      const nodes = Array.isArray(data?.nodes) ? data.nodes : [];
      const edges = Array.isArray(data?.edges) ? data.edges : [];
      setGraph({ nodes, edges });
      if (nodes.length > 0 && !selectedNodeId) setSelectedNodeId(nodes[0].id);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [selectedNodeId]);

  useEffect(() => {
    loadGraph();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const layout = useMemo(() => {
    const nodes = graph.nodes || [];
    const cx = 320;
    const cy = 220;
    const radius = nodes.length <= 1 ? 0 : Math.min(165, 95 + nodes.length * 10);
    const positions = {};
    nodes.forEach((node, idx) => {
      const angle = (2 * Math.PI * idx) / Math.max(nodes.length, 1) - Math.PI / 2;
      positions[node.id] = {
        x: cx + radius * Math.cos(angle),
        y: cy + radius * Math.sin(angle),
      };
    });
    return positions;
  }, [graph.nodes]);

  const selectedNode = graph.nodes.find((n) => n.id === selectedNodeId) || null;
  const connectedEdges = useMemo(
    () =>
      graph.edges.filter(
        (e) => e.source === selectedNodeId || e.target === selectedNodeId
      ),
    [graph.edges, selectedNodeId]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Badge variant="brand">Research Discovery · Interactive SVG</Badge>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            Research Knowledge Graph
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Visualize verified paper connections based on shared authors, topics,
            algorithms, and datasets. No unsupported relationships are generated.
          </p>
        </div>
        <Button variant="secondary" icon={RefreshCw} onClick={loadGraph}>
          Refresh Graph
        </Button>
      </div>

      {error && (
        <InfoBanner variant="error" title="Graph error">
          {error}
        </InfoBanner>
      )}

      {loading ? (
        <LoadingState title="Building knowledge graph from your library..." />
      ) : graph.nodes.length === 0 ? (
        <Card>
          <CardContent>
            <EmptyState
              icon={Network}
              title="No papers to connect yet"
              description="Upload PDFs or save papers from Discover Papers to visualize verified relationships."
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <div>
                <CardTitle>Paper Relationship Map</CardTitle>
                <CardDescription>
                  {graph.nodes.length} paper node(s) · {graph.edges.length} evidence-backed edge(s)
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <svg
                viewBox="0 0 640 440"
                className="h-[380px] w-full min-w-[520px] rounded-xl border border-slate-100 bg-slate-50/60"
                role="img"
                aria-label="Research Knowledge Graph"
              >
                {/* Edges */}
                {graph.edges.map((edge) => {
                  const p1 = layout[edge.source];
                  const p2 = layout[edge.target];
                  if (!p1 || !p2) return null;
                  const isHighlighted =
                    edge.source === selectedNodeId || edge.target === selectedNodeId;
                  return (
                    <line
                      key={edge.id}
                      x1={p1.x}
                      y1={p1.y}
                      x2={p2.x}
                      y2={p2.y}
                      stroke={isHighlighted ? '#4f46e5' : '#cbd5e1'}
                      strokeWidth={isHighlighted ? 2.5 : 1.5}
                      strokeOpacity={isHighlighted ? 0.95 : 0.65}
                    />
                  );
                })}

                {/* Clickable Nodes */}
                {graph.nodes.map((node) => {
                  const pos = layout[node.id];
                  if (!pos) return null;
                  const isSelected = node.id === selectedNodeId;
                  const shortLabel =
                    node.title.length > 18
                      ? `${node.title.slice(0, 18)}…`
                      : node.title;
                  return (
                    <g
                      key={node.id}
                      transform={`translate(${pos.x}, ${pos.y})`}
                      onClick={() => setSelectedNodeId(node.id)}
                      className="cursor-pointer"
                    >
                      <circle
                        r={isSelected ? 26 : 20}
                        fill={isSelected ? '#4f46e5' : '#ffffff'}
                        stroke={isSelected ? '#312e81' : '#6366f1'}
                        strokeWidth={isSelected ? 3 : 2}
                      />
                      <text
                        textAnchor="middle"
                        dy="4"
                        fontSize="10"
                        fontWeight="600"
                        fill={isSelected ? '#ffffff' : '#334155'}
                      >
                        {node.year || 'PDF'}
                      </text>
                      <text
                        textAnchor="middle"
                        dy="40"
                        fontSize="11"
                        fontWeight="500"
                        fill="#1e293b"
                      >
                        {shortLabel}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Node &amp; Evidence Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {!selectedNode ? (
                <p className="text-xs text-slate-500">Click any paper node to inspect details.</p>
              ) : (
                <>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      {selectedNode.title}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      {selectedNode.source} {selectedNode.year ? `· ${selectedNode.year}` : ''}
                    </p>
                  </div>

                  {selectedNode.algorithms?.length > 0 && (
                    <div>
                      <p className="mb-1 text-[11px] font-semibold uppercase text-slate-500">
                        Algorithms
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {selectedNode.algorithms.map((a) => (
                          <Badge key={a} variant="accent">{a}</Badge>
                        ))}
                      </div>
                    </div>
                  )}

                  {selectedNode.datasets?.length > 0 && (
                    <div>
                      <p className="mb-1 text-[11px] font-semibold uppercase text-slate-500">
                        Datasets
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {selectedNode.datasets.map((d) => (
                          <Badge key={d} variant="neutral">{d}</Badge>
                        ))}
                      </div>
                    </div>
                  )}

                  {selectedNode.source_type === 'uploaded' && (
                    <Button
                      variant="subtle"
                      size="sm"
                      icon={FileSearch}
                      onClick={() => navigate(`/analysis?paperId=${selectedNode.id}`)}
                    >
                      Open Paper Analysis
                    </Button>
                  )}

                  <div className="border-t border-slate-100 pt-3">
                    <p className="mb-2 text-[11px] font-semibold uppercase text-slate-500">
                      Connected Papers ({connectedEdges.length})
                    </p>
                    {connectedEdges.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        No shared metadata links found with other papers yet.
                      </p>
                    ) : (
                      <ul className="space-y-2.5">
                        {connectedEdges.map((edge) => {
                          const otherId =
                            edge.source === selectedNodeId ? edge.target : edge.source;
                          const other = graph.nodes.find((n) => n.id === otherId);
                          return (
                            <li
                              key={edge.id}
                              className="rounded-xl border border-slate-100 bg-slate-50 p-2.5 text-xs"
                            >
                              <button
                                type="button"
                                onClick={() => setSelectedNodeId(otherId)}
                                className="font-semibold text-brand-700 hover:underline text-left"
                              >
                                {other?.title || 'Connected paper'}
                              </button>
                              <div className="mt-1 space-y-0.5 text-[11px] text-slate-600">
                                {edge.evidence.map((ev, i) => (
                                  <p key={i}>
                                    <strong>{ev.label}:</strong> {ev.values.join(', ')}
                                  </p>
                                ))}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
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
