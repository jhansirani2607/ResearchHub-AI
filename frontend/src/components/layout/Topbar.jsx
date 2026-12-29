import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { LogOut, Menu, Search } from 'lucide-react';
import { ALL_MODULES, getModuleByPath } from '../../config/modules.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLayout } from '../../context/LayoutContext.jsx';
import { Modal } from '../ui/index.js';

function getInitials(name) {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((part) => part[0]?.toUpperCase() || '').join('') || 'U';
}

export function Topbar() {
  const { openMobileMenu } = useLayout();
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');

  const currentModule = getModuleByPath(location.pathname);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const filteredModules = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return ALL_MODULES;
    return ALL_MODULES.filter(
      (item) =>
        item.label.toLowerCase().includes(trimmed) ||
        item.sectionLabel.toLowerCase().includes(trimmed) ||
        item.description.toLowerCase().includes(trimmed)
    );
  }, [query]);

  const handleNavigate = (path) => {
    navigate(path);
    setSearchOpen(false);
    setQuery('');
  };

  return (
    <>
      <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur-sm sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          {/* Mobile menu button */}
          <button
            type="button"
            onClick={openMobileMenu}
            aria-label="Open navigation menu"
            className="rounded-lg p-2 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 lg:hidden"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>

          {/* Current section & page title */}
          <div className="min-w-0">
            <p className="hidden text-[11px] font-medium uppercase tracking-wider text-slate-400 sm:block">
              {currentModule ? currentModule.sectionLabel : 'RESEARCHHUB AI'}
            </p>
            <h1 className="truncate text-base font-semibold text-slate-900 sm:text-lg">
              {currentModule ? currentModule.label : 'Page Not Found'}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          {/* Quick module finder */}
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="Search modules (Ctrl+K)"
            className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-500 transition-colors hover:border-slate-300 hover:bg-white hover:text-slate-800"
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Jump to module...</span>
            <kbd className="hidden rounded border border-slate-200 bg-white px-1.5 py-0.5 font-sans text-[10px] font-medium text-slate-400 md:inline">
              Ctrl K
            </kbd>
          </button>

          {/* Settings / Account shortcut */}
          <button
            type="button"
            onClick={() => navigate('/settings')}
            aria-label="Open Settings"
            title={user ? `${user.full_name} (${user.email})` : 'Account & Settings'}
            className="flex items-center gap-2.5 rounded-xl border border-transparent px-2 py-1 text-slate-700 transition-colors hover:border-slate-200 hover:bg-slate-50"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-600 to-accent-600 text-xs font-semibold text-white">
              {getInitials(user?.full_name)}
            </span>
            <span className="hidden max-w-[140px] truncate text-xs font-medium lg:inline">
              {user ? user.full_name : 'Account'}
            </span>
          </button>

          {/* Sign out */}
          <button
            type="button"
            onClick={() => {
              logout();
              navigate('/login', { replace: true });
            }}
            aria-label="Sign out"
            title="Sign out"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </header>

      <Modal
        open={searchOpen}
        onClose={() => {
          setSearchOpen(false);
          setQuery('');
        }}
        title="Jump to a module"
        description="Search across all 17 ResearchHub AI modules."
      >
        <div className="space-y-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Type a module name (e.g., Ask AI, Upload, Gaps)..."
              aria-label="Filter modules"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:bg-white"
            />
          </div>

          <ul className="max-h-72 space-y-1 overflow-y-auto pr-1 scrollbar-thin">
            {filteredModules.length > 0 ? (
              filteredModules.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => handleNavigate(item.path)}
                      className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-brand-50"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Icon
                          className="h-4 w-4 shrink-0 text-brand-600"
                          aria-hidden="true"
                        />
                        <span className="truncate text-sm font-medium text-slate-800">
                          {item.label}
                        </span>
                      </span>
                      <span className="shrink-0 text-[11px] font-medium text-slate-400">
                        {item.sectionLabel}
                      </span>
                    </button>
                  </li>
                );
              })
            ) : (
              <li className="px-3 py-6 text-center text-sm text-slate-500">
                No modules match &ldquo;{query}&rdquo;.
              </li>
            )}
          </ul>
        </div>
      </Modal>
    </>
  );
}
