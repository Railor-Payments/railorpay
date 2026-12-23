import type { CSSProperties } from "react";

/** The sleepers from the Railor mark. `filled` lights them from the left; `run` loops as a loader. */
export function Track({ count = 24, filled = 0, run = false, wide = false, state, className = "" }: {
  count?: number;
  filled?: number;
  run?: boolean;
  wide?: boolean;
  state?: "ok" | "bad";
  className?: string;
}) {
  return <span aria-hidden="true" data-state={state} className={["track", run && "track-run", wide && "track-wide", className].filter(Boolean).join(" ")}>
    {Array.from({ length: count }, (_, i) => <i key={i} className={i < filled ? "on" : undefined} style={{ "--i": i } as CSSProperties}/>)}
  </span>;
}

export function PageLoad({ label = "Loading Railor Pay" }: { label?: string }) {
  return <div className="page-load" role="status"><Track count={12} run/><span>{label}</span></div>;
}
