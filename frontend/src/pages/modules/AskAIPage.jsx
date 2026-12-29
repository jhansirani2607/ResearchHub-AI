import { useCallback, useEffect, useState } from 'react';
import {
  MessageSquarePlus,
  MessageSquareText,
  Send,
  Trash2,
} from 'lucide-react';
import { fetchLibraryPapers } from '../../services/paperService.js';
import {
  askRagQuestion,
  deleteConversation,
  fetchConversationMessages,
  fetchConversations,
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
} from '../../components/ui/index.js';

export function AskAIPage() {
  const [papers, setPapers] = useState([]);
  const [selectedPaperIds, setSelectedPaperIds] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [activeConvId, setActiveConvId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState('');

  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const loadInitial = useCallback(async () => {
    setLoading(true);
    try {
      const [paperList, convList] = await Promise.all([
        fetchLibraryPapers({ source_type: 'uploaded', status: 'completed' }),
        fetchConversations(),
      ]);
      const pList = Array.isArray(paperList) ? paperList : [];
      setPapers(pList);
      setConversations(Array.isArray(convList) ? convList : []);
      if (pList.length > 0 && selectedPaperIds.length === 0) {
        setSelectedPaperIds([pList[0].id]);
      }
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [selectedPaperIds.length]);

  useEffect(() => {
    loadInitial();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openConversation = async (conv) => {
    setActiveConvId(conv.id);
    if (conv.paper_ids?.length) setSelectedPaperIds(conv.paper_ids);
    try {
      const msgs = await fetchConversationMessages(conv.id);
      setMessages(Array.isArray(msgs) ? msgs : []);
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const startNewChat = () => {
    setActiveConvId(null);
    setMessages([]);
    setError('');
  };

  const handleClearChat = async (convId) => {
    try {
      await deleteConversation(convId);
      setConversations((prev) => prev.filter((c) => c.id !== convId));
      if (activeConvId === convId) startNewChat();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const togglePaper = (id) => {
    setSelectedPaperIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleAsk = async (event) => {
    event.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || selectedPaperIds.length === 0 || sending) return;

    setSending(true);
    setError('');
    setMessages((prev) => [
      ...prev,
      { id: `temp-${Date.now()}`, role: 'user', content: trimmed, sources: [] },
    ]);
    setQuestion('');

    try {
      const res = await askRagQuestion({
        question: trimmed,
        paper_ids: selectedPaperIds,
        conversation_id: activeConvId,
      });
      setActiveConvId(res.conversation_id);
      setMessages((prev) => [...prev, res.message]);
      const convList = await fetchConversations();
      setConversations(Array.isArray(convList) ? convList : []);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Badge variant="accent">Paper Intelligence · RAG + FAISS</Badge>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            Ask AI
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Ask grounded questions across selected PDFs. Answers cite exact paper
            names and page numbers retrieved from FAISS.
          </p>
        </div>
        <Button variant="secondary" icon={MessageSquarePlus} onClick={startNewChat}>
          New Chat
        </Button>
      </div>

      {error && (
        <InfoBanner variant="error" title="Ask AI error">
          {error}
        </InfoBanner>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left column: paper selector & chat history */}
        <div className="space-y-4 lg:col-span-4">
          <Card>
            <CardHeader>
              <CardTitle>Selected Papers ({selectedPaperIds.length})</CardTitle>
            </CardHeader>
            <CardContent className="max-h-56 space-y-2 overflow-y-auto scrollbar-thin">
              {loading ? (
                <p className="text-xs text-slate-500">Loading papers...</p>
              ) : papers.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No indexed PDFs yet. Upload papers first.
                </p>
              ) : (
                papers.map((paper) => (
                  <label
                    key={paper.id}
                    className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-100 bg-slate-50/70 p-2.5 text-xs hover:bg-brand-50/50"
                  >
                    <input
                      type="checkbox"
                      checked={selectedPaperIds.includes(paper.id)}
                      onChange={() => togglePaper(paper.id)}
                      className="mt-0.5 rounded border-slate-300 text-brand-600"
                    />
                    <span className="min-w-0 font-medium text-slate-800">
                      {paper.title}
                    </span>
                  </label>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Conversations ({conversations.length})</CardTitle>
            </CardHeader>
            <CardContent className="max-h-64 space-y-2 overflow-y-auto scrollbar-thin">
              {conversations.length === 0 ? (
                <p className="text-xs text-slate-500">No saved chats yet.</p>
              ) : (
                conversations.map((conv) => (
                  <div
                    key={conv.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 ${
                      activeConvId === conv.id
                        ? 'border-brand-300 bg-brand-50/70'
                        : 'border-slate-100 bg-slate-50/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => openConversation(conv)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-xs font-medium text-slate-900">
                        {conv.title}
                      </p>
                      <p className="text-[11px] text-slate-500">{conv.updated_at}</p>
                    </button>
                    <button
                      type="button"
                      aria-label="Clear chat"
                      onClick={() => handleClearChat(conv.id)}
                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right column: chat window */}
        <Card className="flex flex-col lg:col-span-8">
          <CardHeader>
            <CardTitle>Grounded Research Chat</CardTitle>
            {activeConvId && (
              <Button
                variant="ghost"
                size="sm"
                icon={Trash2}
                onClick={() => handleClearChat(activeConvId)}
              >
                Clear Chat
              </Button>
            )}
          </CardHeader>
          <CardContent className="flex flex-1 flex-col gap-4">
            <div className="min-h-[340px] max-h-[480px] flex-1 space-y-4 overflow-y-auto pr-1 scrollbar-thin">
              {messages.length === 0 ? (
                <EmptyState
                  icon={MessageSquareText}
                  title="Ask a question about your papers"
                  description="Select one or more indexed PDFs on the left and ask about methodology, datasets, results, or limitations."
                />
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`rounded-2xl p-4 text-sm ${
                      msg.role === 'user'
                        ? 'ml-auto max-w-[85%] bg-brand-600 text-white'
                        : 'mr-auto max-w-[92%] border border-slate-200 bg-slate-50 text-slate-800'
                    }`}
                  >
                    <p className="whitespace-pre-line leading-relaxed">{msg.content}</p>
                    {msg.not_found && (
                      <div className="mt-2">
                        <Badge variant="warning">
                          Not found in selected papers
                        </Badge>
                      </div>
                    )}
                    {msg.sources?.length > 0 && (
                      <div className="mt-3 space-y-1 border-t border-slate-200/80 pt-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          Retrieved Sources
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {msg.sources.map((src, idx) => (
                            <Badge key={`${src.chunk_id}-${idx}`} variant="brand">
                              {src.paper_title} · p. {src.page_number}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleAsk} className="flex gap-2 border-t border-slate-100 pt-3">
              <input
                type="text"
                placeholder="Ask a question based on selected papers..."
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                disabled={sending}
                className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-300 focus:outline-none"
              />
              <Button
                type="submit"
                variant="primary"
                icon={Send}
                loading={sending}
                disabled={!question.trim() || selectedPaperIds.length === 0}
              >
                Ask
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
