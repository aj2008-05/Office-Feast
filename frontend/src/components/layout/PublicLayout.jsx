import brandMark from "../../assets/brandMark.svg";

/**
 * Stripped-down mobile-first layout for employees.
 * Intentionally contains ZERO HR links or management navigation.
 */
export function PublicLayout({ children }) {
  return (
    <div className="min-h-screen bg-canvas flex flex-col">
      <header className="border-b border-hairline bg-surface">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <img src={brandMark} alt="" className="h-8 w-8" />
            <div>
              <p className="font-display text-base font-bold leading-tight text-ink">
                Office Feast
              </p>
              <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                Event Registration
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-6 sm:py-8">{children}</main>

      <footer className="border-t border-hairline bg-surface/60 py-4 text-center text-xs text-ink-muted">
        Office Feast • Employee RSVP Portal
      </footer>
    </div>
  );
}
