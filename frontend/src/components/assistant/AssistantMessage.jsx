import { Sparkles, User } from "lucide-react";
import { formatIstDateTime } from "../../utils/formatters.js";
import { Badge } from "../ui/Badge.jsx";

/**
 * Renders a single HR question or AI assistant explanation safely as plain text.
 * Never uses dangerouslySetInnerHTML so untrusted response text cannot execute scripts.
 */
export function AssistantMessage({ message }) {
  const isHr = message.role === "hr";

  return (
    <div className={`flex ${isHr ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-2xl rounded-xl border px-4 py-3 text-sm shadow-2xs space-y-1.5 ${
          isHr
            ? "border-brand-slate bg-brand-slate text-white"
            : "border-hairline bg-surface text-ink"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            {isHr ? (
              <>
                <User className="h-3.5 w-3.5" aria-hidden="true" />
                <span>HR Organiser</span>
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5 text-brand-amber" aria-hidden="true" />
                <span>Office Feast AI Assistant</span>
                <Badge variant="warning" className="ml-1 py-0 text-[10px] leading-4">
                  Advisory
                </Badge>
              </>
            )}
          </span>
          <span
            className={`text-[11px] tabular-nums ${isHr ? "text-white/75" : "text-ink-muted"}`}
          >
            {formatIstDateTime(message.createdAt)}
          </span>
        </div>

        <p
          className={`whitespace-pre-wrap break-words leading-relaxed ${
            isHr ? "text-white/95" : "text-ink"
          }`}
        >
          {message.content}
        </p>
      </div>
    </div>
  );
}
