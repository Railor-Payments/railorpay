import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { reducedMotion } from "./motion";

const phone = "(max-width: 720px)";

/**
 * The hero film: a camera follows the line across still water while the coin turns.
 * The still is the film's first frame, so the page paints at once and the film takes over unseen.
 * It loads after the page, waits off screen, and never starts for reduced motion or data saver.
 */
export function Film() {
  const video = useRef<HTMLVideoElement>(null);
  const [file, setFile] = useState("");
  const [live, setLive] = useState(false);
  const [held, setHeld] = useState(false);
  const hold = useRef(false);
  hold.current = held;
  useEffect(() => {
    const saver = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (reducedMotion() || saver) return;
    const small = window.matchMedia(phone);
    const pick = () => { setLive(false); setFile(small.matches ? "rails-m" : "rails"); };
    const begin = () => { wait = window.setTimeout(pick, 200); };
    let wait = 0;
    if (document.readyState === "complete") begin(); else window.addEventListener("load", begin, { once: true });
    small.addEventListener("change", pick);
    return () => { clearTimeout(wait); window.removeEventListener("load", begin); small.removeEventListener("change", pick); };
  }, []);
  useEffect(() => {
    const node = video.current;
    if (!node || !file) return;
    let seen = true;
    // React does not reflect `muted`, and browsers only autoplay muted film.
    node.muted = true;
    const update = () => { if (seen && !hold.current && !document.hidden) node.play().catch(() => undefined); else node.pause(); };
    const watch = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; update(); });
    watch.observe(node);
    document.addEventListener("visibilitychange", update);
    return () => { watch.disconnect(); document.removeEventListener("visibilitychange", update); };
  }, [file]);
  const toggle = () => {
    setHeld(!held);
    if (held) video.current?.play().catch(() => undefined); else video.current?.pause();
  };
  return <>
    <picture>
      <source media={phone} srcSet="/brand/scene/rails-m.webp" width="1080" height="1920"/>
      <img src="/brand/scene/rails.webp" srcSet="/brand/scene/rails-s.webp 1400w, /brand/scene/rails.webp 2400w" sizes="100vw" width="2400" height="1650" alt="" {...{ fetchpriority: "high" }}/>
    </picture>
    {file && <video key={file} ref={video} src={"/brand/scene/" + file + ".mp4"} data-live={live} aria-hidden="true" tabIndex={-1}
      muted loop playsInline autoPlay disablePictureInPicture disableRemotePlayback preload="auto" onPlaying={() => setLive(true)}/>}
    {live && <button type="button" className="hero-pause" aria-label={held ? "Play background film" : "Pause background film"} onClick={toggle}>
      {held ? <Play size={14} aria-hidden fill="currentColor"/> : <Pause size={14} aria-hidden fill="currentColor"/>}
    </button>}
  </>;
}
