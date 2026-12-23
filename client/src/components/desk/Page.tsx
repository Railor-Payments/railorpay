import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, Search, X } from "lucide-react";
import { Link } from "wouter";
import { useDeskTools } from "./Desk";

type PageProps = {
  title: string;
  subtitle?: ReactNode;
  /** Buttons that belong to the whole page. */
  actions?: ReactNode;
  back?: { href: string; label: string };
  search?: string;
  onSearch?: (value: string) => void;
  searchLabel?: string;
  tools?: ReactNode;
  /** `narrow` keeps forms and single records at a readable width. */
  width?: "full" | "narrow";
  className?: string;
  children: ReactNode;
};

/** One frame for every workspace page: heading, actions, then the content. */
export function Page({ title, subtitle, actions, back, search, onSearch, searchLabel = "Search", tools, width = "full", className = "", children }: PageProps) {
  const slot = useDeskTools();
  useEffect(() => {
    const before = document.title;
    document.title = title + " · Railor Pay";
    return () => { document.title = before; };
  }, [title]);
  return <>
    {slot && (onSearch || tools) && createPortal(<>{onSearch && <PageSearch label={searchLabel} value={search ?? ""} onChange={onSearch}/>}{tools}</>, slot)}
    <main id="desk-main" className={"page " + className} data-width={width} tabIndex={0}>
      <div className="page-in">
        <header className="page-head">
          <div>
            {back && <Link href={back.href} className="page-back"><ArrowLeft/>{back.label}</Link>}
            <h1>{title}</h1>
            {subtitle && <p>{subtitle}</p>}
          </div>
          {actions && <div className="page-actions">{actions}</div>}
        </header>
        {children}
      </div>
    </main>
  </>;
}

function PageSearch({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  return <div className="desk-search" data-open={open || !!value}>
    <button type="button" className="desk-icon" aria-label={label} onClick={() => setOpen(true)}><Search/></button>
    <label>
      <Search aria-hidden="true"/>
      <input key={String(open)} autoFocus={open} type="search" aria-label={label} placeholder={label} value={value} onChange={event => onChange(event.target.value)}
        onBlur={() => !value && setOpen(false)} data-testid="input-search-payments"/>
      {(open || value) && <button type="button" aria-label="Clear search" onMouseDown={event => event.preventDefault()} onClick={() => { onChange(""); setOpen(false); }}><X/></button>}
    </label>
  </div>;
}
