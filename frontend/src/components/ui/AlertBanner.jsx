import { AlertCircle, AlertTriangle, CheckCircle2, Info } from "lucide-react";

const BANNER_STYLES = {
  info: {
    container: "bg-[#F1F5F9] border-[#CBD5E1] text-[#1E293B]",
    icon: Info,
  },
  success: {
    container: "bg-[#DCFCE7] border-[#BBF7D0] text-[#14532D]",
    icon: CheckCircle2,
  },
  warning: {
    container: "bg-[#FEF3C7] border-[#FDE68A] text-[#78350F]",
    icon: AlertTriangle,
  },
  danger: {
    container: "bg-[#FEE2E2] border-[#FECACA] text-[#7F1D1D]",
    icon: AlertCircle,
  },
};

export function AlertBanner({
  variant = "info",
  title = "",
  children,
  action = null,
  className = "",
}) {
  const style = BANNER_STYLES[variant] || BANNER_STYLES.info;
  const Icon = style.icon;

  return (
    <div
      role={variant === "danger" || variant === "warning" ? "alert" : "status"}
      className={`flex flex-col gap-3 rounded-[10px] border p-4 sm:flex-row sm:items-start sm:justify-between ${style.container} ${className}`}
    >
      <div className="flex items-start gap-3">
        <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <div className="text-sm">
          {title && <p className="font-semibold">{title}</p>}
          {children && <div className={title ? "mt-1 opacity-95" : ""}>{children}</div>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
