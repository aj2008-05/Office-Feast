import { useEffect, useRef, useState } from "react";
import { RotateCcw, Send, Sparkles, Trash2 } from "lucide-react";
import { VALIDATION_LIMITS } from "../../config/constants.js";
import { normalizeText } from "../../utils/formatters.js";
import { validateAssistantQuestion } from "../../utils/validation.js";
import { AlertBanner } from "../ui/AlertBanner.jsx";
import { Button } from "../ui/Button.jsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui/Card.jsx";
import { Textarea } from "../ui/Textarea.jsx";
import { AssistantMessage } from "./AssistantMessage.jsx";
import { SuggestedQuestions } from "./SuggestedQuestions.jsx";

/**
 * Session-scoped conversational assistant panel following API_CONTRACT §7 & PROJECT_SPEC §8.
 * Sends one question at a time without retaining or forwarding conversation history to the API.
 */
export function AssistantChatPanel({
  eventName,
  messages = [],
  isSending = false,
  errorBanner = "",
  failedQuestion = "",
  onSendQuestion,
  onRetryFailed,
  onClearConversation,
  onClearError,
}) {
  const [draft, setDraft] = useState("");
  const [localError, setLocalError] = useState("");
  const threadEndRef = useRef(null);

  useEffect(() => {
    if (threadEndRef.current && typeof threadEndRef.current.scrollIntoView === "function") {
      threadEndRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [messages.length, isSending]);

  const handleSubmitText = async (questionText) => {
    if (isSending) return;
    const cleaned = normalizeText(questionText);
    const validationErr = validateAssistantQuestion(cleaned);
    if (validationErr) {
      setLocalError(validationErr);
      return;
    }

    setLocalError("");
    if (questionText === draft) {
      setDraft("");
    }
    await onSendQuestion(cleaned);
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    await handleSubmitText(draft);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmitText(draft);
    }
  };

  const trimmedLength = normalizeText(draft).length;

  return (
    <Card className="flex flex-col">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-brand-amber" aria-hidden="true" />
            <span>AI Event Assistant</span>
          </CardTitle>
          <CardDescription>
            Session-only explainer for <strong>{eventName}</strong>. Answers rely exclusively on
            aggregate event data and Python analysis — never employee names or private records.
          </CardDescription>
        </div>

        {messages.length > 0 && (
          <Button
            variant="ghost"
            size="sm"
            className="shrink-0 self-start"
            onClick={() => {
              setLocalError("");
              onClearConversation();
            }}
            disabled={isSending}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Clear Conversation
          </Button>
        )}
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Scrollable Session Conversation Feed */}
        <div
          aria-live="polite"
          aria-label="Assistant conversation"
          className="max-h-[420px] min-h-[240px] overflow-y-auto rounded-lg border border-hairline bg-canvas/70 p-4 space-y-3"
        >
          {/* Welcome System Card (always shown first) */}
          <div className="rounded-lg border border-hairline bg-surface p-4 text-sm text-ink-secondary space-y-1.5">
            <p className="font-semibold text-ink">
              Ask about attendance balance, category gaps, serving estimates, or dietary flags
            </p>
            <p className="text-xs leading-relaxed">
              This assistant is read-only and sends one independent question at a time via our Python
              backend. Conversation messages stay only in active React memory and are cleared when
              switching events, logging out, or when your session expires.
            </p>
          </div>

          {messages.map((msg) => (
            <AssistantMessage key={msg.id} message={msg} />
          ))}

          {isSending && (
            <div className="flex justify-start">
              <div
                role="status"
                className="inline-flex items-center gap-2 rounded-xl border border-hairline bg-surface px-4 py-2.5 text-xs font-medium text-ink-secondary shadow-2xs"
              >
                <span
                  className="h-2 w-2 animate-pulse rounded-full bg-brand-amber"
                  aria-hidden="true"
                />
                <span>Reviewing aggregate event summary and analysis...</span>
              </div>
            </div>
          )}

          <div ref={threadEndRef} />
        </div>

        {/* Errors & Manual Retry */}
        {(localError || errorBanner) && (
          <AlertBanner
            variant="danger"
            title="Assistant could not complete your question"
            action={
              failedQuestion && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={onRetryFailed}
                  disabled={isSending}
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Retry Question
                </Button>
              )
            }
          >
            {localError || errorBanner}
          </AlertBanner>
        )}

        {/* Suggested Prompts */}
        <SuggestedQuestions
          disabled={isSending}
          onSelectQuestion={(prompt) => handleSubmitText(prompt)}
        />

        {/* Multiline Input Form */}
        <form onSubmit={handleFormSubmit} noValidate className="space-y-3 border-t border-hairline pt-4">
          <div className="space-y-1">
            <Textarea
              id="assistant-question-input"
              label="Ask a Question About This Event"
              rows={3}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                if (localError) setLocalError("");
                if (errorBanner) onClearError();
              }}
              onKeyDown={handleKeyDown}
              placeholder="e.g. Do we have enough food for everyone? (Press Enter to send, Shift+Enter for new line)"
              error={trimmedLength > VALIDATION_LIMITS.MAX_LONG_TEXT ? `Question cannot exceed ${VALIDATION_LIMITS.MAX_LONG_TEXT} characters.` : ""}
              helperText={`Trimmed length: ${trimmedLength}/${VALIDATION_LIMITS.MAX_LONG_TEXT} characters • Cannot query individual employee identities or make event changes.`}
              disabled={isSending}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-ink-muted">
              Advisory explanations only — cannot modify registrations or guarantee food safety.
            </span>
            <Button type="submit" variant="primary" size="md" loading={isSending}>
              <Send className="h-4 w-4" aria-hidden="true" />
              Ask Assistant
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
