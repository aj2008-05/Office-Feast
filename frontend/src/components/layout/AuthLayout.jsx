import brandMark from "../../assets/brandMark.svg";
import { SnowfallToggle, useSnowfall } from "./SnowfallToggle.jsx";

export function AuthLayout({ children }) {
  const snow = useSnowfall();
  return (
    <div className="winter-login min-h-screen bg-canvas flex flex-col justify-center px-4 py-10">
      <div data-snowfall={snow.enabled} className="mx-auto w-full max-w-md animate-fade-in-up">
        <div className="winter-brand flex items-center gap-3">
          <img src={brandMark} alt="" className="h-9 w-9" />
          <div>
            <span className="font-display text-xl font-bold text-white">Office Feast</span>
            <p className="text-xs text-sky-100">Workplace Potluck Coordination</p>
          </div>
        </div>
        {children}
        <div className="mt-4"><SnowfallToggle {...snow} /></div>
      </div>
    </div>
  );
}
