import { useState } from "react";

// Fill the tree from top to bottom, with extra trees for larger events.
const spots = Array.from({ length: 6 }, (_, row) =>
  Array.from({ length: row + 1 }, (_, i) => [100 + (i - row / 2) * 22, 52 + row * 21])
).flat();
const colors = ["#ff6069", "#ffcf56", "#76eaff", "#ff91bf"];

export function ChristmasTree({ count }) {
  const [lit, setLit] = useState(true);
  const [page, setPage] = useState(0);
  const trees = Math.max(1, Math.ceil(count / spots.length));
  const current = Math.min(page, trees - 1);
  const visible = spots.slice(0, count - current * spots.length);

  return (
    <section aria-label="Christmas tree" className="feast-tree flex flex-wrap items-center justify-center gap-x-6 rounded-2xl px-5 py-3 text-white">
      <svg viewBox="0 0 200 200" className="w-44" aria-hidden="true">
        <ellipse cx="100" cy="183" rx="78" ry="8" fill="#d9f5ff" />
        <path fill="#894a30" d="M91 160h18v25H91z"/>
        {[164, 122, 80].map((y, i) => {
          const w = 79 - i * 22;
          return (
            <g key={y} transform={`translate(100 ${y})`}>
              <path fill={["#076051", "#087760", "#109176"][i]} d={`M0 -${w + 20} L-${w} 0 Q0 19 ${w} 0Z`}/>
              <path d={`M-${w} 0 Q0 19 ${w} 0`} stroke="#dcffff" strokeWidth="5" strokeLinecap="round" fill="none"/>
              <path d={`M-${w * .72} -21 Q0 2 ${w * .72} -21`} stroke={lit ? "#ffdf89" : "#86b7ad"} strokeDasharray="1 8" strokeLinecap="round" strokeWidth="3" fill="none"/>
            </g>
          );
        })}
        <path fill="#ffdb67" className={lit ? "tree-glow" : ""} d="M100 3l5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1Z"/>
        {visible.map(([x, y], i) => (
          <g key={i} transform={`translate(${x} ${y})`}>
            <circle r="6" fill={colors[i % colors.length]} className={lit ? "tree-glow" : ""}/>
            <circle cx="-2" cy="-2" r="1.7" fill="white"/>
          </g>
        ))}
      </svg>
      <div className="pb-3 text-center sm:text-left">
        <h2 className="text-xl font-bold text-white">Our Christmas Tree</h2>
        <p className="mt-1 text-sm text-sky-100">{count} {count === 1 ? "ornament" : "ornaments"} · One for every RSVP</p>
        <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
          <button type="button" onClick={() => setLit(!lit)} className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-ink hover:bg-sky-100">
            {lit ? "Turn lights off" : "Light the tree"}
          </button>
          {trees > 1 && (
            <button type="button" onClick={() => setPage((current + 1) % trees)} className="rounded-full border px-4 py-2 text-sm">
              Tree {current + 1} of {trees} · Next →
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
