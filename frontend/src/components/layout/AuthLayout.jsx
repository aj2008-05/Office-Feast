import brandMark from "../../assets/brandMark.svg";

export function AuthLayout({ children }) {
  return (
    <div className="winter-login min-h-screen bg-canvas flex flex-col justify-center px-4 py-10">
      <div className="mx-auto w-full max-w-md animate-fade-in-up">
        <div className="winter-brand flex items-center gap-3">
          <img src={brandMark} alt="" className="h-9 w-9" />
          <div>
            <span className="font-display text-xl font-bold text-white">Office Feast</span>
            <p className="text-xs text-sky-100">Workplace Potluck Coordination</p>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}
