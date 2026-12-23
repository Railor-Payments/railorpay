import { useState, type CSSProperties } from "react";
import "@/styles/chart.css";

export type Bar = { label: string; value: number; tick?: string };

/**
 * Columns drawn as railway sleepers. Every sleeper in a column has the same height, so the
 * height is the value. Each column is focusable and announces its own figure.
 */
export function SleeperChart({ bars, format, axisFormat = compact, label, height = 240, axis = true, empty = "No payments in this period." }: {
  bars: Bar[];
  format: (value: number) => string;
  /** The scale at the side. Short figures by default, so the plot keeps the room. */
  axisFormat?: (value: number) => string;
  label: string;
  height?: number;
  axis?: boolean;
  empty?: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const top = ceiling(Math.max(0, ...bars.map(bar => bar.value)));
  const per = bars.length <= 8 ? 9 : bars.length <= 14 ? 5 : bars.length <= 31 ? 3 : 1;
  const none = !bars.some(bar => bar.value > 0);
  const chosen = active === null ? null : bars[active];
  return <div className="sleepers" style={{ "--h": height + "px" } as CSSProperties} data-axis={axis} data-many={bars.length > 14}>
    {axis && !none && <div className="sleepers-axis num" aria-hidden="true">{[top, top / 2, 0].map(value => <span key={value}>{axisFormat(value)}</span>)}</div>}
    <div className="sleepers-plot" role="group" aria-label={label} onMouseLeave={() => setActive(null)}>
      {none ? <p className="sleepers-empty">{empty}</p> : bars.map((bar, i) => <button type="button" key={bar.label + i} aria-label={bar.label + ", " + format(bar.value)}
        data-active={active === i} data-dim={active !== null && active !== i} style={{ "--v": top ? bar.value / top : 0, "--i": i / bars.length } as CSSProperties}
        onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(null)} onClick={() => setActive(i)}>
        {Array.from({ length: per }, (_, n) => <i key={n}/>)}
      </button>)}
      {chosen && active !== null && <div className="sleepers-tip" role="status" style={{ left: Math.min(92, Math.max(8, (active + .5) / bars.length * 100)) + "%" }}><b className="num">{format(chosen.value)}</b><span>{chosen.label}</span></div>}
    </div>
    {bars.some(bar => bar.tick) && <div className="sleepers-ticks" aria-hidden="true">{bars.map((bar, i) => <span key={i}>{bar.tick}</span>)}</div>}
  </div>;
}

const compact = (value: number) => value.toLocaleString("en-US", { notation: value >= 10000 ? "compact" : "standard", maximumFractionDigits: 2 });

function ceiling(value: number) {
  if (value <= 0) return 0;
  const unit = Math.pow(10, Math.floor(Math.log10(value)));
  return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map(n => n * unit).find(n => n >= value) ?? value;
}
