import { useCallback, useEffect, useRef, useState } from "react";
import { apiClient } from "../api/apiClient.js";
import { ERROR_CODES } from "../config/constants.js";
import { useAuth } from "./useAuth.js";
import { normalizeText } from "../utils/formatters.js";
import { exceedsRequestByteLimit, validateAssistantQuestion } from "../utils/validation.js";

/**
 * In-memory, session-scoped chat state for the event's Gemini AI assistant.
 * - Stores messages strictly in React state (never localStorage or sessionStorage).
 * - Sends ONLY { question } with zero conversation history or employee records.
 * - Automatically clears on eventId changes, logout, session expiry, or 401/403 loss.
 * - Guards against delayed responses arriving after event switch, chat clear, or logout.
 */
export function useEventAssistant(eventId) {
  const { isAuthenticated, registerSessionCleanup } = useAuth();
  const [messages, setMessages] = useState([]);
  const [isSending, setIsSending] = useState(false);
  const [errorBanner, setErrorBanner] = useState("");
  const [failedQuestion, setFailedQuestion] = useState("");

  const sessionSeqRef = useRef(0);
  const activeEventIdRef = useRef(eventId);
  const isAuthenticatedRef = useRef(isAuthenticated);
  const inFlightLockRef = useRef(false);

  activeEventIdRef.current = eventId;
  isAuthenticatedRef.current = isAuthenticated;

  const resetConversation = useCallback(() => {
    sessionSeqRef.current += 1;
    inFlightLockRef.current = false;
    setMessages([]);
    setIsSending(false);
    setErrorBanner("");
    setFailedQuestion("");
  }, []);

  // Reset cleanly when switching to a different event
  useEffect(() => {
    resetConversation();
  }, [eventId, resetConversation]);

  // Clear immediately on logout, expiry timer, 401, or 403
  useEffect(() => {
    if (!isAuthenticated) {
      resetConversation();
    }
  }, [isAuthenticated, resetConversation]);

  useEffect(() => {
    if (!registerSessionCleanup) return undefined;
    return registerSessionCleanup(() => {
      resetConversation();
    });
  }, [registerSessionCleanup, resetConversation]);

  const askQuestion = useCallback(
    async (rawQuestion) => {
      if (!eventId || inFlightLockRef.current || isSending) return false;

      const cleaned = normalizeText(rawQuestion);
      const validationMsg = validateAssistantQuestion(cleaned);
      if (validationMsg) {
        setErrorBanner(validationMsg);
        return false;
      }

      const payload = { question: cleaned };
      if (exceedsRequestByteLimit(payload)) {
        setErrorBanner("Question exceeds the 64 KiB request size limit.");
        return false;
      }

      const requestSeq = sessionSeqRef.current;
      const targetEventId = eventId;
      inFlightLockRef.current = true;
      setIsSending(true);
      setErrorBanner("");
      setFailedQuestion("");

      const hrMessage = {
        id: `msg-hr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        role: "hr",
        content: cleaned,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, hrMessage]);

      try {
        const res = await apiClient.askAssistant(targetEventId, cleaned);

        // Discard delayed responses if event switched, cleared, or auth session ended
        if (
          sessionSeqRef.current !== requestSeq ||
          activeEventIdRef.current !== targetEventId ||
          !isAuthenticatedRef.current
        ) {
          return false;
        }

        const answer = res?.data?.answer || "No explanation was returned by the assistant.";
        const assistantMessage = {
          id: `msg-ai-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          role: "assistant",
          content: answer,
          createdAt: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, assistantMessage]);
        return true;
      } catch (err) {
        if (
          sessionSeqRef.current !== requestSeq ||
          activeEventIdRef.current !== targetEventId ||
          !isAuthenticatedRef.current
        ) {
          return false;
        }

        if (err.code === ERROR_CODES.VALIDATION_ERROR) {
          setErrorBanner(
            err.message ||
              "That question cannot be processed. Please avoid requesting identifiable employee information."
          );
          // Do not auto-offer privacy-rejected retry unless corrected; allow typing a new question
          setFailedQuestion("");
        } else {
          setErrorBanner(
            err.message ||
              "The Gemini AI assistant is temporarily unavailable. Other dashboard features remain fully available."
          );
          setFailedQuestion(cleaned);
        }
        return false;
      } finally {
        if (sessionSeqRef.current === requestSeq) {
          inFlightLockRef.current = false;
          setIsSending(false);
        }
      }
    },
    [eventId, isSending]
  );

  const retryLastFailed = useCallback(async () => {
    if (!failedQuestion || inFlightLockRef.current) return false;
    const questionToRetry = failedQuestion;
    // Remove previous failed duplicate HR turn before retrying OR keep history accurate cleanly:
    // keep chronological flow clean by sending same single question via askQuestion
    return askQuestion(questionToRetry);
  }, [failedQuestion, askQuestion]);

  return {
    messages,
    isSending,
    errorBanner,
    failedQuestion,
    clearError: () => setErrorBanner(""),
    askQuestion,
    retryLastFailed,
    clearConversation: resetConversation,
  };
}
