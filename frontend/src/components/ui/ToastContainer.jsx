import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { useToast } from "../../hooks/useToast.js";

const TOAST_VARIANTS = {
  info: { box: "border-[#CBD5E1] bg-surface text-ink", icon: Info, iconColor: "text-ink-secondary" },
  success: {
    box: "border-[#BBF7D0] bg-surface text-ink",
    icon: CheckCircle2,
    iconColor: "text-[#15803D]",
  },
  warning: {
    box: "border-[#FDE68A] bg-surface text-ink",
    icon: AlertTriangle,
    iconColor: "text-brand-amber",
  },
  danger: {
    box: "border-[#FECACA] bg-surface text-ink",
    icon: AlertCircle,
    iconColor: "text-[#B91C1C]",
  },
};

export function ToastContainer() {
  const { toasts, dismissToast } = useToast();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
    >
      {toasts.map((toast) => {
        const style = TOAST_VARIANTS[toast.variant] || TOAST_VARIANTS.info;
        const Icon = style.icon;
        return (
          <div
            key={toast.id}
            role="status"
            className={`animate-fade-in-up flex items-start gap-3 rounded-[10px] border p-3.5 shadow-lg ${style.box}`}
          >
            <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${style.iconColor}`} aria-hidden="true" />
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-semibold text-ink">{toast.title}</p>
              {toast.description && (
                <p className="mt-0.5 text-xs text-ink-secondary">{toast.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="rounded p-1 text-ink-muted hover:bg-subtle hover:text-ink cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
