import { Loader2 } from "lucide-react";

const VARIANT_CLASSES = {
  primary:
    "bg-brand-slate text-white hover:bg-brand-slate-hover border border-transparent shadow-xs",
  accent:
    "bg-brand-amber text-white hover:bg-brand-amber-hover border border-transparent shadow-xs",
  secondary:
    "bg-surface text-ink border border-hairline-strong hover:bg-subtle",
  ghost:
    "bg-transparent text-ink-secondary hover:text-ink hover:bg-subtle border border-transparent",
  danger:
    "bg-[#B91C1C] text-white hover:bg-[#991B1B] border border-transparent shadow-xs",
};

const SIZE_CLASSES = {
  sm: "min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-md gap-1.5",
  md: "min-h-[42px] px-4 py-2 text-sm font-medium rounded-lg gap-2",
  lg: "min-h-[46px] px-5 py-2.5 text-sm font-semibold rounded-lg gap-2",
};

export function Button({
  type = "button",
  variant = "primary",
  size = "md",
  loading = false,
  disabled = false,
  className = "",
  children,
  ...props
}) {
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      className={`inline-flex items-center justify-center transition-colors duration-150 cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary} ${SIZE_CLASSES[size] || SIZE_CLASSES.md} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />}
      {children}
    </button>
  );
}
