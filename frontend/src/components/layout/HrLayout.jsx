import { useEffect, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { CalendarDays, LogOut, Menu, Palette, PlusCircle, X } from "lucide-react";
import brandMark from "../../assets/brandMark.svg";
import { SnowfallToggle, useSnowfall } from "./SnowfallToggle.jsx";
import { ENV } from "../../config/env.js";
import { useAuth } from "../../hooks/useAuth.js";
import { useUnsavedChanges } from "../../state/UnsavedChangesContext.jsx";
import { Badge } from "../ui/Badge.jsx";
import { Button } from "../ui/Button.jsx";

export function HrLayout({ children }) {
  const snow = useSnowfall();
  const { user, signOut } = useAuth();
  const { confirmNavigation } = useUnsavedChanges();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems = [
    { to: "/hr/events", label: "Events", icon: CalendarDays, end: true },
    { to: "/hr/events/new", label: "Create Event", icon: PlusCircle },
  ];

  if (import.meta.env.DEV && ENV.useMockApi) {
    navItems.push({ to: "/dev/ui-kit", label: "UI Components", icon: Palette });
  }

  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
      }
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileMenuOpen]);

  const handleSignOut = () => {
    setMobileMenuOpen(false);
    signOut();
    navigate("/login", { replace: true });
  };

  const sidebarContent = (
    <div className="winter-sidebar flex h-full flex-col overflow-y-auto">
      <div>
        <div className="flex items-center justify-between border-b border-hairline px-5 py-4">
          <div className="flex items-center gap-2.5">
            <img src={brandMark} alt="" className="h-8 w-8" />
            <div>
              <p className="font-display text-base font-bold leading-tight text-ink">
                Office Feast
              </p>
              <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                HR Workspace
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-ink-secondary hover:bg-subtle md:hidden cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {import.meta.env.DEV && ENV.useMockApi && (
          <div className="border-b border-hairline bg-[#FEF3C7]/60 px-5 py-2.5">
            <Badge variant="warning" dot>
              Dev Mock API Active
            </Badge>
          </div>
        )}

        <nav aria-label="HR primary navigation" className="space-y-1 p-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={(event) => {
                  event.preventDefault();
                  confirmNavigation(() => {
                    setMobileMenuOpen(false);
                    navigate(item.to);
                  });
                }}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-subtle text-ink border border-hairline"
                      : "text-ink-secondary hover:bg-subtle/70 hover:text-ink border border-transparent"
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0 text-brand-amber" aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
        <SnowfallToggle {...snow} />
      </div>

      <div className="winter-friend" aria-hidden="true" />
      <div className="border-t border-hairline p-4 space-y-3">
        {user && (
          <div className="rounded-lg border border-hairline bg-subtle/70 px-3 py-2.5 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                Signed In
              </p>
              <Badge variant="success" pill className="px-2 py-0 text-[10px]">
                HR
              </Badge>
            </div>
            <p className="truncate text-xs font-medium text-ink" title={user.username}>
              {user.username}
            </p>
          </div>
        )}
        <Button variant="secondary" size="sm" className="w-full" onClick={handleSignOut}>
          <LogOut className="h-4 w-4" aria-hidden="true" />
          Sign Out
        </Button>
      </div>
    </div>
  );

  return (
    <div data-snowfall={snow.enabled} className="winter-world min-h-screen bg-canvas flex flex-col md:flex-row">
      <a
        href="#hr-main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-brand-slate focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
      >
        Skip to main content
      </a>

      {/* Tablet & Desktop Persistent Sidebar (md breakpoint: 768px+) */}
      <aside className="hidden md:block md:w-56 lg:w-64 md:shrink-0 md:border-r md:border-hairline md:bg-surface">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Top Bar (< 768px) */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-hairline bg-surface px-4 py-3 md:hidden">
        <div className="flex items-center gap-2.5">
          <img src={brandMark} alt="" className="h-7 w-7" />
          <span className="font-display text-base font-bold text-ink">Office Feast</span>
          {import.meta.env.DEV && ENV.useMockApi && (
            <Badge variant="warning" className="text-[11px]">
              Mock
            </Badge>
          )}
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="Open navigation menu"
          aria-expanded={mobileMenuOpen}
          className="rounded-lg border border-hairline p-2 text-ink hover:bg-subtle cursor-pointer"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
      </header>

      {/* Mobile Slide-Over Drawer (< 768px) */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#1C1917]/40 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="HR navigation drawer"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <aside className="h-full w-64 border-r border-hairline bg-surface shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <main id="hr-main-content" className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl animate-fade-in-up">{children || <Outlet />}</div>
      </main>
    </div>
  );
}
