/**
 * Crisp KPI metric card for HR Event Overview dashboards.
 */
export function StatCard({
  label,
  value,
  subtext = "",
  icon: Icon = null,
  tone = "default",
  className = "",
}) {
  const toneAccent = {
    default: "text-brand-amber bg-subtle",
    success: "text-[#15803D] bg-[#DCFCE7]",
    warning: "text-[#92400E] bg-[#FEF3C7]",
    neutral: "text-[#334155] bg-[#F1F5F9]",
  };

  return (
    <div
      className={`rounded-[10px] border border-hairline bg-surface p-4 sm:p-5 flex flex-col justify-between gap-3 ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">{label}</p>
        {Icon && (
          <div
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
              toneAccent[tone] || toneAccent.default
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
          </div>
        )}
      </div>

      <div>
        <p className="font-display text-2xl font-bold tracking-tight text-ink tabular-nums">
          {value}
        </p>
        {subtext && <p className="mt-1 text-xs text-ink-secondary">{subtext}</p>}
      </div>
    </div>
  );
}
