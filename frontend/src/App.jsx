import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import { ProtectedRoute } from './components/auth/ProtectedRoute.jsx';
import { AppShell } from './components/layout/AppShell.jsx';
import { LoginPage } from './pages/auth/LoginPage.jsx';
import { RegisterPage } from './pages/auth/RegisterPage.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { NotFoundPage } from './pages/NotFoundPage.jsx';
import { DiscoverPapersPage } from './pages/modules/DiscoverPapersPage.jsx';
import { UploadPapersPage } from './pages/modules/UploadPapersPage.jsx';
import { MyLibraryPage } from './pages/modules/MyLibraryPage.jsx';
import { PaperAnalysisPage } from './pages/modules/PaperAnalysisPage.jsx';
import { AskAIPage } from './pages/modules/AskAIPage.jsx';
import { ComparePapersPage } from './pages/modules/ComparePapersPage.jsx';
import { ResearchGapValidationPage } from './pages/modules/ResearchGapValidationPage.jsx';
import { ContradictionAnalysisPage } from './pages/modules/ContradictionAnalysisPage.jsx';
import { ResearchIdeaDiscoveryPage } from './pages/modules/ResearchIdeaDiscoveryPage.jsx';
import { MethodologyFeasibilityPage } from './pages/modules/MethodologyFeasibilityPage.jsx';
import { ResearchTrendAnalysisPage } from './pages/modules/ResearchTrendAnalysisPage.jsx';
import { ResearchKnowledgeGraphPage } from './pages/modules/ResearchKnowledgeGraphPage.jsx';
import { ProposalGenerationPage } from './pages/modules/ProposalGenerationPage.jsx';
import { SavedResearchPage } from './pages/modules/SavedResearchPage.jsx';
import { HistoryPage } from './pages/modules/HistoryPage.jsx';
import { SettingsPage } from './pages/modules/SettingsPage.jsx';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* Public Auth Routes */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          {/* Protected Workspace Routes */}
          <Route
            element={
              <ProtectedRoute>
                <AppShell />
              </ProtectedRoute>
            }
          >
          {/* WORKSPACE – Project Management */}
          <Route index element={<DashboardPage />} />
          <Route path="/discover" element={<DiscoverPapersPage />} />
          <Route path="/upload" element={<UploadPapersPage />} />
          <Route path="/library" element={<MyLibraryPage />} />

          {/* PAPER INTELLIGENCE – AI Paper Analysis */}
          <Route path="/analysis" element={<PaperAnalysisPage />} />
          <Route path="/ask-ai" element={<AskAIPage />} />
          <Route path="/compare" element={<ComparePapersPage />} />
          <Route path="/research-gaps" element={<ResearchGapValidationPage />} />
          <Route path="/contradictions" element={<ContradictionAnalysisPage />} />

          {/* RESEARCH DISCOVERY – New Research Opportunities */}
          <Route path="/research-ideas" element={<ResearchIdeaDiscoveryPage />} />
          <Route path="/methodology" element={<MethodologyFeasibilityPage />} />
          <Route path="/trends" element={<ResearchTrendAnalysisPage />} />
          <Route path="/knowledge-graph" element={<ResearchKnowledgeGraphPage />} />

          {/* RESEARCH PLANNING – Research Documentation */}
          <Route path="/proposals" element={<ProposalGenerationPage />} />
          <Route path="/saved-research" element={<SavedResearchPage />} />

          {/* PERSONAL – User Management */}
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/settings" element={<SettingsPage />} />

            {/* Fallback */}
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
