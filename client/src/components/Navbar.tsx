import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { useLocation } from "wouter";

const links = [
  ["/#videos", "How it works"],
  ["/#product", "Product"],
  ["/#integration", "SDKs"],
  ["/#compare", "Compare"],
  ["/#why", "Why us"],
  ["/pricing", "Pricing"],
  ["/docs", "Developers"],
];

/** `over` lets the bar sit on artwork until the page is scrolled. */
export function Navbar({ over = false }: { over?: boolean }) {
  const [open, setOpen] = useState(false);
  const [top, setTop] = useState(true);
  const [location] = useLocation();
  const menu = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const update = () => setTop(window.scrollY < 24);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  useEffect(() => {
    if (!open) return;
    const wide = window.matchMedia("(min-width: 1020px)");
    function dismiss(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        menu.current?.focus();
      }
    }
    const close = () => setOpen(false);
    document.documentElement.style.overflow = "hidden";
    window.addEventListener("keydown", dismiss);
    wide.addEventListener("change", close);
    return () => {
      document.documentElement.style.overflow = "";
      window.removeEventListener("keydown", dismiss);
      wide.removeEventListener("change", close);
    };
  }, [open]);
  return <header className="nav" data-testid="navbar" data-over={over && top && !open} data-open={open}>
    <div className="nav-bar">
      <a className="nav-logo" href="/" aria-label="Railor Pay home" onClick={() => setOpen(false)}>
        <img src="/brand/railor-pay.svg" width="145" height="38" alt="Railor Pay" />
        <img src="/brand/railor-pay-light.svg" width="145" height="38" alt="" aria-hidden="true" />
      </a>
      <nav className="nav-links" id="pay-navigation" aria-label="Main navigation">
        {links.map(([href, label], i) => <a key={href} href={href} style={{ "--i": i } as React.CSSProperties}
          aria-current={location === href ? "page" : undefined} onClick={() => setOpen(false)}>{label}</a>)}
        <a className="btn btn-white nav-menu-login" href="/login">Sign in <ArrowRight size={17}/></a>
      </nav>
      <a className="nav-login" href="/login">Sign in</a>
      <button ref={menu} type="button" className="nav-toggle" onClick={() => setOpen(!open)} aria-label={open ? "Close navigation" : "Open navigation"}
        aria-controls="pay-navigation" aria-expanded={open}><i/><i/><i/></button>
    </div>
  </header>;
}
