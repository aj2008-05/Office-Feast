export function EmptyState({ icon: Icon, title, description, action = null, className = "" }) {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-[10px] border border-dashed border-hairline-strong bg-surface px-6 py-12 text-center ${className}`}
    >
      {Icon && (
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-subtle text-brand-amber">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
      )}
      <h3 className="font-display text-base font-semibold text-ink">{title}</h3>
      {description && (
        <p className="mt-1.5 max-w-md text-sm text-ink-secondary">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
