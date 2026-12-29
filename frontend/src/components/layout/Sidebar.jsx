import { useEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { BookOpen, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { SIDEBAR_SECTIONS } from '../../config/modules.js';
import { useLayout } from '../../context/LayoutContext.jsx';

export function Sidebar() {
  const {
    sidebarCollapsed,
    toggleSidebarCollapse,
    mobileMenuOpen,
    closeMobileMenu,
  } = useLayout();
  const location = useLocation();

  // Close mobile drawer whenever route changes
  useEffect(() => {
    closeMobileMenu();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  // Allow Escape key to close mobile drawer
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') closeMobileMenu();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen, closeMobileMenu]);

  return (
    <>
      {/* Mobile backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-[1px] lg:hidden"
          onClick={closeMobileMenu}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Primary navigation"
        className={`fixed inset-y-0 left-0 z-50 flex flex-col border-r border-slate-200 bg-white transition-all duration-200 lg:static lg:z-auto ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        } ${sidebarCollapsed ? 'w-72 lg:w-[76px]' : 'w-72 lg:w-[272px]'}`}
      >
        {/* Brand Header */}
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-100 px-4">
          <NavLink
            to="/"
            className="flex min-w-0 items-center gap-2.5 rounded-lg"
            title="ResearchHub AI — Dashboard"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-600 to-accent-600 text-white shadow-sm">
              <BookOpen className="h-5 w-5" aria-hidden="true" />
            </div>
            <div
              className={`min-w-0 transition-opacity ${
                sidebarCollapsed ? 'lg:hidden' : 'block'
              }`}
            >
              <span className="block truncate text-sm font-bold tracking-tight text-slate-900">
                ResearchHub AI
              </span>
              <span className="block truncate text-[11px] font-medium text-slate-500">
                Academic Assistant
              </span>
            </div>
          </NavLink>

          {/* Mobile close button */}
          <button
            type="button"
            onClick={closeMobileMenu}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 lg:hidden"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Navigation Sections */}
        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4 scrollbar-thin">
          {SIDEBAR_SECTIONS.map((section) => (
            <div key={section.id}>
              <div
                className={`mb-1.5 px-2.5 ${
                  sidebarCollapsed ? 'lg:hidden' : 'block'
                }`}
              >
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {section.label}
                </p>
              </div>
              {sidebarCollapsed && (
                <div
                  className="mx-auto mb-2 hidden h-px w-6 bg-slate-200 lg:block"
                  aria-hidden="true"
                />
              )}

              <ul className="space-y-0.5">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.id}>
                      <NavLink
                        to={item.path}
                        end={item.path === '/'}
                        title={sidebarCollapsed ? item.label : undefined}
                        aria-label={item.label}
                        className={({ isActive }) =>
                          `group flex items-center gap-3 rounded-xl px-2.5 py-2 text-sm font-medium transition-colors duration-150 ${
                            isActive
                              ? 'bg-brand-50 text-brand-700'
                              : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                          } ${sidebarCollapsed ? 'lg:justify-center lg:px-0' : ''}`
                        }
                      >
                        {({ isActive }) => (
                          <>
                            <Icon
                              className={`h-[18px] w-[18px] shrink-0 transition-colors ${
                                isActive
                                  ? 'text-brand-600'
                                  : 'text-slate-400 group-hover:text-slate-700'
                              }`}
                              aria-hidden="true"
                            />
                            <span
                              className={`truncate ${
                                sidebarCollapsed ? 'lg:hidden' : 'block'
                              }`}
                            >
                              {item.label}
                            </span>
                          </>
                        )}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        {/* Desktop Collapse Toggle */}
        <div className="hidden shrink-0 border-t border-slate-100 p-3 lg:block">
          <button
            type="button"
            onClick={toggleSidebarCollapse}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 ${
              sidebarCollapsed ? 'justify-center' : 'justify-between'
            }`}
          >
            {!sidebarCollapsed && <span>Collapse sidebar</span>}
            {sidebarCollapsed ? (
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </aside>
    </>
  );
}
