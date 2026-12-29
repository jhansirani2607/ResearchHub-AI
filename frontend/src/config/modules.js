import {
  LayoutDashboard,
  Compass,
  Upload,
  Library,
  FileSearch,
  MessageSquareText,
  GitCompareArrows,
  SearchCheck,
  Scale,
  Lightbulb,
  Wrench,
  TrendingUp,
  Network,
  FileText,
  BookmarkCheck,
  History,
  Settings,
} from 'lucide-react';

/**
 * Single source of truth for the 5 sidebar sections and all 17 ResearchHub AI modules.
 * Used by Sidebar, Topbar breadcrumbs, React Router, Dashboard quick access, and module views.
 */
export const SIDEBAR_SECTIONS = [
  {
    id: 'workspace',
    label: 'WORKSPACE',
    subtitle: 'Project Management',
    items: [
      {
        id: 'dashboard',
        label: 'Dashboard',
        path: '/',
        icon: LayoutDashboard,
        phase: 'Phase 2 (Shell) · Phase 3 (Live Data)',
        description:
          'Monitor uploaded papers, completed analyses, saved insights, and research activity from live backend data.',
      },
      {
        id: 'discover',
        label: 'Discover Papers',
        path: '/discover',
        icon: Compass,
        phase: 'Phase 7',
        description:
          'Search scientific papers across arXiv (and Semantic Scholar once API key approval completes) with deduplication, filtering, and pagination.',
        capabilities: [
          'Search by research topic or keywords across external academic APIs',
          'Filter by publication year, author, and relevance with deduplicated results',
          'Inspect abstracts, venues, external links, and save papers to My Library',
        ],
        evidenceNote:
          'All paper metadata comes directly from verified external API responses (arXiv now; Semantic Scholar after key approval).',
        relatedPaths: ['/library', '/upload'],
      },
      {
        id: 'upload',
        label: 'Upload Papers',
        path: '/upload',
        icon: Upload,
        phase: 'Phase 4',
        description:
          'Upload single or multiple PDF papers for PyMuPDF page-preserving extraction, chunking, CPU PyTorch embeddings, and FAISS indexing.',
        capabilities: [
          'Drag-and-drop multi-PDF upload with format and size validation',
          'Page-preserving text extraction with PyMuPDF and scanned-PDF OCR notice',
          'Automatic chunking, embedding generation, FAISS storage, and MongoDB metadata',
        ],
        evidenceNote:
          'Scanned image-only PDFs will be clearly flagged as requiring OCR instead of silently producing empty analysis.',
        relatedPaths: ['/library', '/analysis'],
      },
      {
        id: 'library',
        label: 'My Library',
        path: '/library',
        icon: Library,
        phase: 'Phase 7',
        description:
          'Manage all uploaded and saved research papers with search, status filtering, re-analysis, and confirmed deletion.',
        capabilities: [
          'Search and filter papers by processing status or upload date',
          'Inspect metadata, jump straight into Paper Analysis, or trigger re-analysis',
          'Delete papers safely with confirmation dialog removing metadata and local files',
        ],
        evidenceNote:
          'Each user only sees papers owned by their authenticated account.',
        relatedPaths: ['/upload', '/analysis', '/discover'],
      },
    ],
  },
  {
    id: 'paper-intelligence',
    label: 'PAPER INTELLIGENCE',
    subtitle: 'AI Paper Analysis',
    items: [
      {
        id: 'analysis',
        label: 'Paper Analysis',
        path: '/analysis',
        icon: FileSearch,
        phase: 'Phase 5',
        description:
          'Generate structured, 10-section breakdowns of any uploaded paper with page-level source references.',
        capabilities: [
          'Abstract Summary, Research Problem, Objectives, and Methodology',
          'Algorithms Used, Dataset Details, Experimental Setup, and Results',
          'Explicit Limitations and Future Scope linked to relevant page numbers',
        ],
        evidenceNote:
          'Every extracted finding links back to source page numbers whenever present in the PDF.',
        relatedPaths: ['/upload', '/ask-ai', '/compare'],
      },
      {
        id: 'ask-ai',
        label: 'Ask AI',
        path: '/ask-ai',
        icon: MessageSquareText,
        phase: 'Phase 6',
        description:
          'Ask grounded questions across selected uploaded papers using Retrieval-Augmented Generation (RAG) with page citations.',
        capabilities: [
          'Retrieve relevant PDF chunks from FAISS scoped strictly to selected papers',
          'Generate answers with Gemini citing source paper names and page numbers',
          'Maintain follow-up conversation history and flag missing information clearly',
        ],
        evidenceNote:
          'If evidence is absent from your selected papers, the assistant will explicitly state it was not found.',
        relatedPaths: ['/library', '/analysis'],
      },
      {
        id: 'compare',
        label: 'Compare Papers',
        path: '/compare',
        icon: GitCompareArrows,
        phase: 'Phase 8',
        description:
          'Compare two or more papers side by side across objectives, methodologies, datasets, metrics, results, and limitations.',
        capabilities: [
          'Structured side-by-side comparison tables for 2+ selected papers',
          'Compare problem statements, algorithms, datasets, metrics, and results',
          'AI-generated explanations distinguishing verified facts from interpretation',
        ],
        evidenceNote:
          'Comparisons are anchored strictly to extracted paper sections and cited pages.',
        relatedPaths: ['/analysis', '/research-gaps', '/contradictions'],
      },
      {
        id: 'research-gaps',
        label: 'Research Gap Validation',
        path: '/research-gaps',
        icon: SearchCheck,
        phase: 'Phase 8',
        description:
          'Analyze limitations across multiple papers to surface potentially unexplored research areas with transparent evidence limits.',
        capabilities: [
          'Cross-check stated limitations across your selected papers',
          'Classify findings as potential gaps vs. evidence-supported gaps',
          'Explain confidence levels, citations, and literature coverage caveats',
        ],
        evidenceNote:
          'Findings never claim a gap is globally unique or proven without sufficient literature coverage.',
        relatedPaths: ['/compare', '/research-ideas'],
      },
      {
        id: 'contradictions',
        label: 'Contradiction Analysis',
        path: '/contradictions',
        icon: Scale,
        phase: 'Phase 8',
        description:
          'Detect conflicting conclusions between papers and inspect differences in datasets, metrics, assumptions, and experimental setups.',
        capabilities: [
          'Highlight opposing or divergent findings across selected papers',
          'Place direct evidence quotes from both papers side by side',
          'Suggest plausible methodological or dataset reasons for differences',
        ],
        evidenceNote:
          'Direct paper quotes are displayed separately from AI-suggested explanations for divergence.',
        relatedPaths: ['/compare', '/analysis'],
      },
    ],
  },
  {
    id: 'research-discovery',
    label: 'RESEARCH DISCOVERY',
    subtitle: 'New Research Opportunities',
    items: [
      {
        id: 'research-ideas',
        label: 'Research Idea Discovery',
        path: '/research-ideas',
        icon: Lightbulb,
        phase: 'Phase 9',
        description:
          'Explore potential research directions, motivation, related papers, contributions, and challenges for a chosen topic.',
        capabilities: [
          'Generate structured candidate research ideas from a topic or validated gaps',
          'Explain motivation, expected contributions, and technical challenges',
          'Recommend relevant papers to verify novelty before starting',
        ],
        evidenceNote:
          'Generated ideas are explicitly labeled as AI suggestions requiring literature verification.',
        relatedPaths: ['/research-gaps', '/methodology'],
      },
      {
        id: 'methodology',
        label: 'Methodology & Feasibility',
        path: '/methodology',
        icon: Wrench,
        phase: 'Phase 9',
        description:
          'Evaluate a selected research idea with recommended algorithms, public datasets, tools, difficulty estimates, and a roadmap.',
        capabilities: [
          'Recommend suitable algorithms, public datasets, and software stack',
          'Estimate implementation difficulty, resource requirements, and risks',
          'Generate a step-by-step implementation roadmap for execution',
        ],
        evidenceNote:
          'Feasibility estimates and tool recommendations are planning aids to verify against project constraints.',
        relatedPaths: ['/research-ideas', '/proposals'],
      },
      {
        id: 'trends',
        label: 'Research Trend Analysis',
        path: '/trends',
        icon: TrendingUp,
        phase: 'Phase 10',
        description:
          'Visualize publication trends by year, frequent topics, popular algorithms, and author activity strictly from retrieved metadata.',
        capabilities: [
          'Publication counts by year visualized with interactive Recharts charts',
          'Frequency breakdowns of keywords, algorithms, and emerging topics',
          'Explicit display of analyzed dataset size and publication date range',
        ],
        evidenceNote:
          'Charts are computed strictly from retrieved publication metadata—never synthetic estimates.',
        relatedPaths: ['/discover', '/knowledge-graph'],
      },
      {
        id: 'knowledge-graph',
        label: 'Research Knowledge Graph',
        path: '/knowledge-graph',
        icon: Network,
        phase: 'Phase 10',
        description:
          'Explore verified connections between papers through shared topics, authors, algorithms, and datasets.',
        capabilities: [
          'Link papers using verified shared authors, topics, algorithms, and datasets',
          'Inspect supporting metadata for every relationship edge',
          'Interactive exploration (graph library choice intentionally deferred to Phase 10)',
        ],
        evidenceNote:
          'No relationship edge is created without supporting metadata in the underlying papers.',
        relatedPaths: ['/library', '/trends'],
      },
    ],
  },
  {
    id: 'research-planning',
    label: 'RESEARCH PLANNING',
    subtitle: 'Research Documentation',
    items: [
      {
        id: 'proposals',
        label: 'Proposal Generation',
        path: '/proposals',
        icon: FileText,
        phase: 'Phase 11',
        description:
          'Draft editable academic research proposals complete with structured sections, citations, and PDF/DOCX export.',
        capabilities: [
          'Generate editable drafts: Title, Abstract, Problem, Objectives, and Literature Review',
          'Include Proposed Methodology, Expected Outcomes, and References',
          'Export finalized proposals cleanly to PDF and DOCX formats',
        ],
        evidenceNote:
          'Proposal drafts should be reviewed and verified against cited papers before submission.',
        relatedPaths: ['/methodology', '/saved-research'],
      },
      {
        id: 'saved-research',
        label: 'Saved Research',
        path: '/saved-research',
        icon: BookmarkCheck,
        phase: 'Phase 11',
        description:
          'Organize, search, filter, reopen, and manage saved summaries, comparisons, gaps, ideas, methodologies, and proposals.',
        capabilities: [
          'Store verified summaries, comparisons, gaps, ideas, and proposal drafts',
          'Filter by item type, search by keyword, and reopen full results anytime',
          'Remove outdated items safely with confirmation',
        ],
        evidenceNote:
          'All saved insights preserve their original source references and evidence classification.',
        relatedPaths: ['/analysis', '/proposals', '/history'],
      },
    ],
  },
  {
    id: 'personal',
    label: 'PERSONAL',
    subtitle: 'User Management',
    items: [
      {
        id: 'history',
        label: 'History',
        path: '/history',
        icon: History,
        phase: 'Phase 12',
        description:
          'Track and reopen your uploads, analyses, AI questions, comparisons, gap validations, ideas, and proposals.',
        capabilities: [
          'Chronological log of all private workspace activities',
          'Filter history by activity type or date range',
          'Reopen previously generated analyses, chats, and proposals directly',
        ],
        evidenceNote:
          'Activity history is stored privately per user account in MongoDB Atlas.',
        relatedPaths: ['/saved-research', '/library'],
      },
      {
        id: 'settings',
        label: 'Settings',
        path: '/settings',
        icon: Settings,
        phase: 'Phase 12 (Account Auth in Phase 3)',
        description:
          'Manage your profile, password (Argon2 hashing), AI response preferences, workspace data, and session logout.',
        capabilities: [
          'Update profile details and change account password securely',
          'Customize AI response preferences and citation display defaults',
          'Manage private workspace data and log out cleanly',
        ],
        evidenceNote:
          'Passwords will be hashed using pwdlib[argon2] starting in Phase 3. API keys stay strictly on the backend.',
        relatedPaths: ['/', '/history'],
      },
    ],
  },
];

export const ALL_MODULES = SIDEBAR_SECTIONS.flatMap((section) =>
  section.items.map((item) => ({
    ...item,
    sectionId: section.id,
    sectionLabel: section.label,
    sectionSubtitle: section.subtitle,
  }))
);

export function getModuleByPath(pathname) {
  return ALL_MODULES.find((item) => item.path === pathname) || null;
}

export function getModuleById(id) {
  return ALL_MODULES.find((item) => item.id === id) || null;
}

export const QUICK_ACCESS_IDS = [
  'discover',
  'upload',
  'library',
  'analysis',
  'ask-ai',
  'proposals',
];
