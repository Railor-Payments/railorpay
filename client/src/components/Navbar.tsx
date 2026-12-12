import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { Link, useLocation } from "wouter";

export function Navbar() {
  const [open, setOpen] = useState(false);
  const [location] = useLocation();
  const menu = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    function dismiss(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        menu.current?.focus();
      }
    }
    window.addEventListener("keydown", dismiss);
    return () => window.removeEventListener("keydown", dismiss);
  }, [open]);
  return <header className="pay-nav" data-testid="navbar">
    <div className="pay-nav-inner">
      <Link href="/" aria-label="Railor Pay home" onClick={() => setOpen(false)}><img src="/brand/railor-pay.svg" width="145" height="38" alt="Railor Pay" /></Link>
      <nav className={open ? "pay-nav-links is-open" : "pay-nav-links"} id="pay-navigation" aria-label="Main navigation">
        <a href="/#videos" onClick={() => setOpen(false)}>How it works</a>
        <a href="/#product" onClick={() => setOpen(false)}>Product</a>
        <a href="/#integration" onClick={() => setOpen(false)}>SDKs</a>
        <a href="/#why" onClick={() => setOpen(false)}>Why us</a>
        <Link href="/pricing" aria-current={location === "/pricing" ? "page" : undefined} onClick={() => setOpen(false)}>Pricing</Link>
        <Link href="/docs" aria-current={location === "/docs" ? "page" : undefined} onClick={() => setOpen(false)}>Developers</Link>
      </nav>
      <div className="pay-nav-end"><Link className="pay-nav-login" href="/login">Sign in <ArrowUpRight size={15}/></Link>
      <button ref={menu} type="button" onClick={() => setOpen(!open)} aria-label={open ? "Close navigation" : "Open navigation"} aria-controls="pay-navigation" aria-expanded={open} className="pay-menu">{open ? <X/> : <Menu/>}</button></div>
    </div>
  </header>;
}
