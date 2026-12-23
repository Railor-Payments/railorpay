import { useEffect, useRef, useState, type RefObject } from "react";

const quiet = "(prefers-reduced-motion: reduce)";

export const reducedMotion = () => typeof window !== "undefined" && window.matchMedia(quiet).matches;

export function useMedia(query: string, initial = false) {
  const [match, setMatch] = useState(initial);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatch(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);
  return match;
}

/** True once motion is allowed. Starts false so the server and first paint are still. */
export function useMotionOk() {
  return useMedia("(prefers-reduced-motion: no-preference)");
}

/**
 * Arms [data-reveal] and [data-reveal-lines] below the fold, then releases each on entry.
 * Markup stays visible when JavaScript is off or motion is reduced.
 */
export function useReveal(root: RefObject<HTMLElement>) {
  useEffect(() => {
    if (!root.current || !window.IntersectionObserver || reducedMotion()) return;
    const watch = new IntersectionObserver(entries => entries.forEach(({ isIntersecting, target }) => {
      if (!isIntersecting) return;
      for (const name of ["data-reveal", "data-reveal-lines"]) if (target.hasAttribute(name)) target.setAttribute(name, "in");
      watch.unobserve(target);
    }), { rootMargin: "0px 0px -9% 0px", threshold: .08 });
    root.current.querySelectorAll<HTMLElement>("[data-reveal], [data-reveal-lines]").forEach(item => {
      if (item.getBoundingClientRect().top < innerHeight * .92) return;
      for (const name of ["data-reveal", "data-reveal-lines"]) if (item.hasAttribute(name)) item.setAttribute(name, "wait");
      watch.observe(item);
    });
    return () => watch.disconnect();
  }, [root]);
}

export function useInView<T extends HTMLElement>(margin = "0px") {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    if (!ref.current || !window.IntersectionObserver) return;
    const watch = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { rootMargin: margin });
    watch.observe(ref.current);
    return () => watch.disconnect();
  }, [margin]);
  return [ref, inView] as const;
}

/**
 * Steps through a scene. `marks` are the times in ms at which each step begins.
 * Returns the last step while still, so a paused scene reads as finished.
 */
export function useScene(marks: number[], playing: boolean, onEnd?: () => void, length = marks[marks.length - 1] + 1800) {
  const [step, setStep] = useState(marks.length - 1);
  const end = useRef(onEnd);
  end.current = onEnd;
  const key = marks.join();
  useEffect(() => {
    if (!playing) { setStep(marks.length - 1); return; }
    setStep(0);
    const timers = marks.map((at, i) => setTimeout(() => setStep(i), at));
    timers.push(setTimeout(() => end.current?.(), length));
    return () => timers.forEach(clearTimeout);
  }, [key, playing, length]);
  return step;
}
