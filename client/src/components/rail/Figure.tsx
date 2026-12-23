import { useEffect, useRef, useState } from "react";
import { reducedMotion } from "./motion";

/** Counts a formatted figure up the first time it is seen. The final text is always in the DOM for readers. */
export function Figure({ value, format, className }: { value: number; format: (value: number) => string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const from = useRef(0);
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (reducedMotion() || !ref.current || !window.IntersectionObserver) { setShown(value); from.current = value; return; }
    let frame = 0;
    const watch = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      watch.disconnect();
      const begin = performance.now(), start = from.current;
      const tick = (now: number) => {
        const t = Math.min(1, (now - begin) / 900), eased = 1 - Math.pow(1 - t, 4);
        from.current = start + (value - start) * eased;
        setShown(t === 1 ? value : from.current);
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    });
    watch.observe(ref.current);
    return () => { watch.disconnect(); cancelAnimationFrame(frame); };
  }, [value]);
  return <span ref={ref} className={["num", className].filter(Boolean).join(" ")}><span aria-hidden="true">{format(shown)}</span><span className="sr-only">{format(value)}</span></span>;
}
