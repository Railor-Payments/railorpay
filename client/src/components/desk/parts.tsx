import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Check, Copy, type LucideIcon } from "lucide-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { TokenLogo } from "@/components/TokenLogo";
import { reducedMotion } from "@/components/rail/motion";

/** A square block with a hairline edge. `flush` lets tables and lists reach the edge. */
export function Pane({ title, note, action, flush, id, className = "", children, testId }: {
  title?: ReactNode; note?: ReactNode; action?: ReactNode; flush?: boolean; id?: string; className?: string; children?: ReactNode; testId?: string;
}) {
  return <section id={id} className={"pane " + className} data-flush={flush} data-testid={testId}>
    {(title || action) && <div className="pane-head"><div>{title && <h2>{title}</h2>}{note && <p>{note}</p>}</div>{action && <div className="pane-action">{action}</div>}</div>}
    {children && <div className="pane-body">{children}</div>}
  </section>;
}

/** Figures in one ruled grid, all sharing their edges. */
export function Figures({ items, className = "" }: { className?: string; items: { label: ReactNode; value: ReactNode; note?: ReactNode; icon?: ReactNode }[] }) {
  return <dl className={"figures " + className} style={{ "--cols": items.length } as CSSProperties}>
    {items.map((item, i) => <div key={i}><dt>{item.label}{item.icon}</dt><dd>{item.value}{item.note && <small>{item.note}</small>}</dd></div>)}
  </dl>;
}

/** Label and value pairs for one record. */
export function Facts({ items, className = "" }: { className?: string; items: ({ label: ReactNode; value: ReactNode; wide?: boolean } | false | null | undefined)[] }) {
  return <dl className={"facts " + className}>
    {items.map((item, i) => item && <div key={i} data-wide={item.wide}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}
  </dl>;
}

const tones: Record<string, "ok" | "wait" | "bad" | "open" | "idle"> = {
  confirmed: "ok", paid: "ok", active: "ok", completed: "ok", delivered: "ok", verified: "ok", approved: "ok", succeeded: "ok", used: "ok", live: "ok", sent: "ok",
  pending: "wait", processing: "wait", retrying: "wait", paused: "wait", under_review: "wait", awaiting: "wait",
  created: "open", open: "open", available: "open",
  failed: "bad", rejected: "bad", blocked: "bad", error: "bad", overdue: "bad", suspended: "bad",
};
const words: Record<string, string> = { created: "Open", confirmed: "Paid", under_review: "In review" };

/** One status word with a square lamp in front, the same everywhere. */
export function Status({ value, label, tone, live }: { value: string; label?: string; tone?: "ok" | "wait" | "bad" | "open" | "idle"; live?: boolean }) {
  const text = label ?? words[value] ?? value.charAt(0).toUpperCase() + value.slice(1).replace(/_/g, " ");
  return <span className="lamp" data-tone={tone ?? tones[value] ?? "idle"} data-live={live ?? (value === "pending" || value === "processing")}>{text}</span>;
}

export function money(value: number | string, digits = 2) {
  const n = typeof value === "number" ? value : parseFloat(value);
  return Number.isFinite(n) ? n.toLocaleString("en-US", { minimumFractionDigits: Math.min(2, digits), maximumFractionDigits: digits }) : "—";
}

/** An amount with its coin. The figure leads and the currency is quieter. */
export function Amount({ value, currency, logo = true, digits }: { value: number | string; currency: string; logo?: boolean; digits?: number }) {
  return <span className="amount">{logo && <TokenLogo currency={currency}/>}<span>{money(value, digits)}</span> <small>{currency}</small></span>;
}

/** Counts up to the figure once, then only moves when the figure changes. */
export function Roll({ value, format = money }: { value: number; format?: (value: number) => string }) {
  const [shown, setShown] = useState(() => reducedMotion() ? value : 0);
  const from = useRef(shown);
  useEffect(() => {
    if (reducedMotion() || from.current === value) { from.current = value; setShown(value); return; }
    const start = performance.now(), first = from.current, length = 1100;
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, (now - start) / length), eased = 1 - Math.pow(1 - t, 4);
      const next = first + (value - first) * eased;
      from.current = t === 1 ? value : next;
      setShown(from.current);
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <><span aria-hidden="true">{format(shown)}</span><span className="sr-only">{format(value)}</span></>;
}

type Step = { label: string; href?: string; onClick?: () => void };

/** Nothing here yet: one plain line and the next step. */
export function Blank({ icon: Icon, title, children, action, second }: { icon?: LucideIcon; title: string; children?: ReactNode; action?: Step; second?: Step }) {
  return <div className="blank">
    <Rails/>
    {Icon && <Icon aria-hidden="true"/>}
    <h3>{title}</h3>
    {children && <p>{children}</p>}
    {(action || second) && <div>{action && <Go step={action}/>}{second && <Go step={second} quiet/>}</div>}
  </div>;
}

function Go({ step, quiet }: { step: Step; quiet?: boolean }) {
  return step.href
    ? <Button asChild variant={quiet ? "outline" : "default"}><Link href={step.href}>{step.label}</Link></Button>
    : <Button type="button" variant={quiet ? "outline" : "default"} onClick={step.onClick}>{step.label}</Button>;
}

/** Two rails meeting at a point: the quiet drawing behind empty places. */
function Rails() {
  return <svg className="blank-rails" viewBox="0 0 640 220" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    {Array.from({ length: 13 }, (_, i) => {
      const t = Math.pow((i + 1) / 13, 2.3), y = 40 + t * 180, half = 4 + t * 190;
      return <line key={i} x1={320 - half * 1.25} x2={320 + half * 1.25} y1={y} y2={y} style={{ "--i": 12 - i } as CSSProperties} strokeWidth={.6 + t * 5}/>;
    })}
    <path d="M317 40 130 220M323 40l187 180"/>
  </svg>;
}

export function Failed({ children, retry }: { children: ReactNode; retry?: () => void }) {
  return <div className="failed" role="alert"><span className="lamp" data-tone="bad">{children}</span>{retry && <Button type="button" variant="outline" size="sm" onClick={retry}>Try again</Button>}</div>;
}

/** Placeholder rows with the same rhythm as the list that replaces them. */
export function RowsWait({ rows = 5 }: { rows?: number }) {
  return <div className="rows-wait" role="status" aria-label="Loading">{Array.from({ length: rows }, (_, i) => <div key={i} style={{ "--i": i } as CSSProperties}><i/><i/><i/><i/></div>)}</div>;
}

/** Copies text and says so in place, so no message has to pop up. */
export function CopyButton({ text, label = "Copy", onCopy, className = "", icon = true, variant = "outline", size = "sm" }: {
  text: string; label?: string; onCopy?: () => void; className?: string; icon?: boolean; variant?: "outline" | "ghost" | "default" | "secondary"; size?: "sm" | "default" | "icon";
}) {
  const [done, setDone] = useState(false);
  useEffect(() => { if (!done) return; const timer = setTimeout(() => setDone(false), 1600); return () => clearTimeout(timer); }, [done]);
  return <Button type="button" variant={variant} size={size} className={className} aria-label={size === "icon" ? done ? "Copied" : label : undefined}
    onClick={event => { event.stopPropagation(); void navigator.clipboard.writeText(text).then(() => { setDone(true); onCopy?.(); }); }}>
    {icon && (done ? <Check/> : <Copy/>)}{size !== "icon" && <span aria-live="polite">{done ? "Copied" : label}</span>}
  </Button>;
}

/** A long address, link or key with its copy button. */
export function CopyLine({ text, label, href }: { text: string; label: string; href?: string }) {
  return <div className="copy-line"><code>{href ? <a href={href} target="_blank" rel="noopener noreferrer">{text}</a> : text}</code><CopyButton text={text} label={label} size="icon" variant="ghost"/></div>;
}

/** Code that is meant to be copied as shown. */
export function CodeBox({ code, title, label = "Copy code" }: { code: string; title?: ReactNode; label?: string }) {
  return <div className="code-box"><div><span>{title}</span><CopyButton text={code} label={label} size="icon" variant="ghost"/></div><pre tabIndex={0}><code>{code}</code></pre></div>;
}

/** Opens a page's form when it is reached with `#new`. */
export function useNew(open: () => void) {
  const run = useRef(open);
  run.current = open;
  useEffect(() => {
    const check = () => {
      if (location.hash !== "#new") return;
      history.replaceState(history.state, "", location.pathname + location.search);
      run.current();
    };
    check();
    const events = ["hashchange", "pushState"];
    events.forEach(name => window.addEventListener(name, check));
    return () => events.forEach(name => window.removeEventListener(name, check));
  }, []);
}
