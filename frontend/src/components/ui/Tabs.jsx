import { NavLink } from "react-router-dom";

/**
 * Horizontal navigation tabs supporting either route links (to) or button callbacks (onClick).
 */
export function Tabs({ items = [], ariaLabel = "Section navigation", className = "" }) {
  return (
    <nav
      aria-label={ariaLabel}
      className={`flex items-center gap-1 overflow-x-auto border-b border-hairline ${className}`}
    >
      {items.map((item) => {
        const Icon = item.icon;
        if (item.to) {
          return (
            <NavLink
              key={item.id || item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `inline-flex shrink-0 items-center gap-2 border-b-2 px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? "border-brand-amber text-ink"
                    : "border-transparent text-ink-secondary hover:border-hairline-strong hover:text-ink"
                }`
              }
            >
              {Icon && <Icon className="h-4 w-4" aria-hidden="true" />}
              <span>{item.label}</span>
              {item.count !== undefined && (
                <span className="rounded-full bg-subtle px-2 py-0.5 font-mono text-xs tabular-nums text-ink-secondary">
                  {item.count}
                </span>
              )}
            </NavLink>
          );
        }

        return (
          <button
            key={item.id || item.label}
            type="button"
            onClick={item.onClick}
            className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
              item.active
                ? "border-brand-amber text-ink"
                : "border-transparent text-ink-secondary hover:border-hairline-strong hover:text-ink"
            }`}
          >
            {Icon && <Icon className="h-4 w-4" aria-hidden="true" />}
            <span>{item.label}</span>
            {item.count !== undefined && (
              <span className="rounded-full bg-subtle px-2 py-0.5 font-mono text-xs tabular-nums text-ink-secondary">
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
