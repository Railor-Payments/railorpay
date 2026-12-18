import { useRef, useState } from "react";
import { AppWindow, Maximize2, X, ZoomIn, ZoomOut } from "lucide-react";

// Screenshot of an example workspace inside a guide. Opens full size in a dialog.
export function DocScreen({ src, alt, label }: { src: string; alt: string; label?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [zoom, setZoom] = useState(false);
  return (
    <figure className="doc-shot">
      <button type="button" aria-label={"Enlarge screenshot: " + alt} aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        <span><AppWindow size={15} />{label || "Example screen"}<i><Maximize2 size={14} />Expand</i></span>
        <img src={src} alt={alt} loading="lazy" decoding="async" />
      </button>
      <figcaption>{alt}</figcaption>
      <dialog ref={dialog} className="doc-shot-zoom" aria-label={alt} onClose={() => setZoom(false)}
        onClick={e => { if (e.target === dialog.current) dialog.current.close(); }}>
        <header>
          <span>Railor Pay · Example workspace</span>
          <button type="button" aria-label={zoom ? "Fit to window" : "Zoom in"} onClick={() => setZoom(!zoom)}>
            {zoom ? <ZoomOut size={19} /> : <ZoomIn size={19} />}
          </button>
          <button type="button" aria-label="Close screenshot" onClick={() => dialog.current?.close()}><X size={19} /></button>
        </header>
        <div data-zoom={zoom}><img src={src} alt={alt} /></div>
      </dialog>
    </figure>
  );
}
