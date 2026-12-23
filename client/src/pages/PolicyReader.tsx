"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, ChevronDown, Printer } from "lucide-react";

type Policy = {
  title: string;
  summary: string;
  sections: { id: string; title: string; paragraphs: string[] }[];
};

const labels = { privacy: "Privacy", terms: "Terms", refunds: "Refunds" };

const art = { privacy: "slab", terms: "switch", refunds: "stack" };

export default function PolicyReader({ kind, policy }: { kind: keyof typeof labels; policy: Policy }) {
  const { title, summary, sections } = policy;
  const [active, setActive] = useState(sections[0]?.id);
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const headings = sections.map(s => document.getElementById(s.id));
    const update = () => {
      const bottom = window.scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
      const heading = bottom ? headings.at(-1) : headings.filter(h => h && h.getBoundingClientRect().top <= 160).pop();
      setActive(heading?.id ?? sections[0]?.id);
    };
    const previous = document.title;
    document.title = title + " | Railor Pay";
    headings.find(h => "#" + h?.id === location.hash)?.scrollIntoView();
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      document.title = previous;
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [sections, title]);

  const contents = <nav aria-label="On this page">
    {sections.map(({ id, title }) =>
      <a key={id} href={"#" + id} aria-current={active === id ? "location" : undefined}
        onClick={() => { if (menu.current) menu.current.open = false; }}>{title}</a>
    )}
  </nav>;

  return <article id="policy">
    <header className="open">
      <div className="open-text">
        <h1>{title}</h1>
        <p>{summary}</p>
        <div className="open-meta"><time dateTime="2026-12-16">Last updated December 16, 2026</time>
          <button type="button" onClick={() => window.print()}><Printer size={16}/> Print or save PDF</button>
        </div>
      </div>
      <div className="open-art" aria-hidden="true"><img src={"/brand/scene/" + art[kind] + ".webp"} alt=""/></div>
    </header>
    <div className="wrap">
      <nav aria-label="Legal documents" className="read-tabs" style={{ paddingInline: 0 }}>
        {Object.entries(labels).map(([slug, label]) =>
          <a key={slug} href={"/legal/" + slug} aria-current={kind === slug ? "page" : undefined}>{label}</a>
        )}
      </nav>
      <div className="read">
        <details ref={menu} className="read-menu">
          <summary>On this page <ChevronDown size={18}/></summary>{contents}
        </details>
        <aside className="read-side"><strong>On this page</strong>{contents}</aside>
        <div className="read-body">
          {sections.map(({id, title, paragraphs}) =>
            <section key={id}>
              <h2 id={id} tabIndex={-1}>{title}</h2>
              {paragraphs.map((paragraph, n) => <p key={n}>
                {paragraph.split(/([\w.+-]+@railor\.xyz)/g).map((part, j) =>
                  j % 2 ? <a key={j} href={"mailto:" + part}>{part}</a> : part)}
              </p>)}
            </section>
          )}
          <a className="read-top" href="#policy"><ArrowUp size={16}/> Back to top</a>
        </div>
      </div>
    </div>
  </article>;
}
