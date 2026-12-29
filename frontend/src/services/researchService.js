import { apiClient } from './api.js';

// --- Discover Papers ---
export const searchExternalPapers = (params) =>
  apiClient.get('/api/discover/search', { params }).then((r) => r.data);
export const saveExternalPaper = (paper) =>
  apiClient.post('/api/discover/save', paper).then((r) => r.data);

// --- Paper Analysis ---
export const fetchAnalyses = () =>
  apiClient.get('/api/analysis').then((r) => r.data);
export const runPaperAnalysis = (paperId) =>
  apiClient
    .post('/api/analysis/run', { paper_id: paperId }, { timeout: 120000 })
    .then((r) => r.data);
export const deleteAnalysis = (id) =>
  apiClient.delete(`/api/analysis/${id}`).then((r) => r.data);

// --- Ask AI (RAG) ---
export const fetchConversations = () =>
  apiClient.get('/api/chat/conversations').then((r) => r.data);
export const fetchConversationMessages = (conversationId) =>
  apiClient
    .get(`/api/chat/conversations/${conversationId}/messages`)
    .then((r) => r.data);
export const deleteConversation = (conversationId) =>
  apiClient.delete(`/api/chat/conversations/${conversationId}`).then((r) => r.data);
export const askRagQuestion = (payload) =>
  apiClient.post('/api/chat/ask', payload, { timeout: 120000 }).then((r) => r.data);

// --- Compare Papers ---
export const fetchComparisons = () =>
  apiClient.get('/api/compare').then((r) => r.data);
export const runPaperComparison = (paperIds) =>
  apiClient
    .post('/api/compare/run', { paper_ids: paperIds }, { timeout: 120000 })
    .then((r) => r.data);
export const deleteComparison = (id) =>
  apiClient.delete(`/api/compare/${id}`).then((r) => r.data);

// --- Research Gap Validation ---
export const fetchResearchGaps = () =>
  apiClient.get('/api/research-gaps').then((r) => r.data);
export const runResearchGapValidation = (paperIds) =>
  apiClient
    .post('/api/research-gaps/run', { paper_ids: paperIds }, { timeout: 120000 })
    .then((r) => r.data);
export const deleteResearchGap = (id) =>
  apiClient.delete(`/api/research-gaps/${id}`).then((r) => r.data);

// --- Contradiction Analysis ---
export const fetchContradictions = () =>
  apiClient.get('/api/contradictions').then((r) => r.data);
export const runContradictionAnalysis = (paperIds) =>
  apiClient
    .post('/api/contradictions/run', { paper_ids: paperIds }, { timeout: 120000 })
    .then((r) => r.data);
export const deleteContradiction = (id) =>
  apiClient.delete(`/api/contradictions/${id}`).then((r) => r.data);

// --- Research Ideas ---
export const fetchResearchIdeas = () =>
  apiClient.get('/api/research-ideas').then((r) => r.data);
export const generateResearchIdeas = (payload) =>
  apiClient
    .post('/api/research-ideas/generate', payload, { timeout: 120000 })
    .then((r) => r.data);
export const deleteResearchIdeas = (id) =>
  apiClient.delete(`/api/research-ideas/${id}`).then((r) => r.data);

// --- Methodology & Feasibility ---
export const fetchMethodologyReports = () =>
  apiClient.get('/api/methodology').then((r) => r.data);
export const generateMethodologyReport = (payload) =>
  apiClient
    .post('/api/methodology/generate', payload, { timeout: 120000 })
    .then((r) => r.data);
export const deleteMethodologyReport = (id) =>
  apiClient.delete(`/api/methodology/${id}`).then((r) => r.data);

// --- Research Trends ---
export const fetchResearchTrends = (params) =>
  apiClient.get('/api/trends', { params, timeout: 45000 }).then((r) => r.data);

// --- Knowledge Graph ---
export const fetchKnowledgeGraph = () =>
  apiClient.get('/api/knowledge-graph').then((r) => r.data);

// --- Proposals ---
export const fetchProposals = () =>
  apiClient.get('/api/proposals').then((r) => r.data);
export const generateProposal = (payload) =>
  apiClient
    .post('/api/proposals/generate', payload, { timeout: 120000 })
    .then((r) => r.data);
export const updateProposal = (id, payload) =>
  apiClient.put(`/api/proposals/${id}`, payload).then((r) => r.data);
export const deleteProposal = (id) =>
  apiClient.delete(`/api/proposals/${id}`).then((r) => r.data);
export const exportProposalBlob = (id, format) =>
  apiClient.get(`/api/proposals/${id}/export/${format}`, {
    responseType: 'blob',
    timeout: 60000,
  });

// --- Saved Research ---
export const fetchSavedResearch = (params) =>
  apiClient.get('/api/saved-research', { params }).then((r) => r.data);
export const saveResearchItem = (payload) =>
  apiClient.post('/api/saved-research', payload).then((r) => r.data);
export const deleteSavedResearch = (id) =>
  apiClient.delete(`/api/saved-research/${id}`).then((r) => r.data);

// --- History ---
export const fetchActivityHistory = (params) =>
  apiClient.get('/api/history', { params }).then((r) => r.data);

// --- Settings ---
export const fetchDataSummary = () =>
  apiClient.get('/api/settings/summary').then((r) => r.data);
export const updateUserProfile = (fullName) =>
  apiClient.put('/api/settings/profile', { full_name: fullName }).then((r) => r.data);
export const changeUserPassword = (payload) =>
  apiClient.put('/api/settings/password', payload).then((r) => r.data);
export const updateAiPreferences = (payload) =>
  apiClient.put('/api/settings/preferences', payload).then((r) => r.data);
export const clearActivityHistory = () =>
  apiClient.delete('/api/settings/history').then((r) => r.data);
