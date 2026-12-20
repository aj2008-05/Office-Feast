const BADGE_VARIANTS = {
  success: "bg-[#DCFCE7] text-[#14532D] border-[#BBF7D0]",
  teal: "bg-[#CCFBF1] text-[#115E59] border-[#99F6E4]",
  warning: "bg-[#FEF3C7] text-[#78350F] border-[#FDE68A]",
  danger: "bg-[#FEE2E2] text-[#7F1D1D] border-[#FECACA]",
  amber: "bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]",
  neutral: "bg-[#F1F5F9] text-[#334155] border-[#CBD5E1]",
};

export function Badge({
  variant = "neutral",
  pill = true,
  dot = false,
  className = "",
  children,
}) {
  const radius = pill ? "rounded-full" : "rounded-md";
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap border px-2.5 py-0.5 text-xs font-medium leading-5 ${radius} ${BADGE_VARIANTS[variant] || BADGE_VARIANTS.neutral} ${className}`}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" aria-hidden="true" />}
      {children}
    </span>
  );
}
