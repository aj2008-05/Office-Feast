/**
 * Copies text to the clipboard using navigator.clipboard when available,
 * returning { ok: true } or { ok: false, error }.
 */
export async function copyTextToClipboard(text) {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return { ok: true };
    } catch {
      // Fall through to execCommand fallback
    }
  }

  if (typeof document !== "undefined") {
    try {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.left = "-9999px";
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand("copy");
      document.body.removeChild(textarea);
      if (copied) return { ok: true };
    } catch {
      // Fall through to failure result
    }
  }

  return {
    ok: false,
    error: "Unable to copy automatically. Please copy the registration URL manually.",
  };
}

export function buildPublicRegistrationUrl(eventId) {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return `${origin}/register/${encodeURIComponent(eventId)}`;
}
