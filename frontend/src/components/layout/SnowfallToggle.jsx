import { useState } from "react";
import { Snowflake } from "lucide-react";

const key = "office-feast-snowfall";

export function useSnowfall() {
  const [enabled, setEnabled] = useState(() => {
    try {
      return localStorage.getItem(key) !== "off";
    } catch {
      return true;
    }
  });

  function toggle() {
    setEnabled(!enabled);
    try {
      localStorage.setItem(key, enabled ? "off" : "on");
    } catch {
      // Storage may be blocked. The switch still works on this page.
    }
  }

  return { enabled, toggle };
}

export function SnowfallToggle({ enabled, toggle }) {
  return (
    <button type="button" role="switch" aria-label="Snowfall" aria-checked={enabled}
      onClick={toggle}
      className="snowfall-switch mx-auto flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-hairline bg-white px-3 text-sm font-semibold text-ink shadow-sm hover:bg-sky-50">
      <Snowflake size={17} aria-hidden="true" />
      Snowfall
      <span aria-hidden="true" className={`w-9 rounded-full p-0.5 ${enabled ? "bg-brand-slate" : "bg-slate-500"}`}>
        <span className={`block size-4 rounded-full bg-white transition-transform ${enabled ? "translate-x-4" : ""}`} />
      </span>
    </button>
  );
}
