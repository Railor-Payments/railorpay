import { useEffect, useRef, useState } from "react";
import Markdown from "react-markdown";
import { ArrowLeft, ArrowRight, ChevronDown, Copy, Search } from "lucide-react";
import { DocsHeader, DocsHome } from "@/components/DocsHome";
import { Footer } from "@/components/Footer";
import { ArcAskBar } from "@/components/ArcAskBar";
import { DocScreen } from "@/components/DocScreen";
import { parseGuides } from "@/lib/guideIndex";
import source from "@/lib/pay-guides.md?raw";
import "./docs.css";
import "./guide-reader.css";

const guides = parseGuides(source);
const sections = [...new Set(guides.map(g => g.section))];
const aliases: Record<string, string> = {
  payments: "create-payment", "list-payments": "transactions", "why-railor-pay": "why-arc-pay",
  subscriptions: "subscriptions-feature", "create-subscription": "subscriptions-feature",
  "list-subscriptions": "subscriptions-feature", "pause-subscription": "subscriptions-feature",
  "cancel-subscription": "subscriptions-feature", "create-webhook": "webhooks",
  "list-webhooks": "webhooks", "get-webhook-events": "arc-pay-problem-solutions",
};

function readDocId() {
  const hash = typeof window === "undefined" ? "" : window.location.hash.slice(1);
  return Object.hasOwn(aliases, hash) ? aliases[hash] : hash || "home";
}

export default function Docs() {
  const [active, setActive] = useState(readDocId);
  const [open, setOpen] = useState(false);
  const [help, setHelp] = useState(false);
  const [query, setQuery] = useState("");
  const [feedback, setFeedback] = useState({id:"", text:""});
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const search = useRef<HTMLInputElement>(null);
  const index = guides.findIndex(g => g.id === active);
  const guide = guides[index];
  const [wide, setWide] = useState(() => typeof window !== "undefined" && window.matchMedia("(min-width: 1150px)").matches);
  useEffect(() => {
    const layout = window.matchMedia("(min-width: 1150px)");
    const update = () => setWide(layout.matches);
    layout.addEventListener("change", update);
    return () => layout.removeEventListener("change", update);
  }, []);
  const [runtime, setRuntime] = useState("Node.js");
  const quickstart = active === "introduction";
  const manual = guide?.section === "Using Railor Pay";
  const reader = guide && ["Getting started", "Using Railor Pay", "Payments API"].includes(guide.section);
  const endpoint = reader && guide.body.match(/^`(GET|POST) ([^`]+)`/);
  const samples = endpoint && wide ? Array.from(guide.body.matchAll(/^```(\w+)\n([\s\S]*?)\n```/gm)) : [];
  const prose = samples.reduce((body, sample) => body.replace(sample[0], ""), guide?.body ?? "");
  const chapters = prose.split(/^#### /m);
  const filtered = guides.filter(g => query.trim().toLowerCase().split(/\s+/)
    .every(word => (g.title + " " + g.keywords).toLowerCase().includes(word)));

  useEffect(() => {
    function navigate() {
      setActive(readDocId());
      setOpen(false);
      setHelp(false);
      setQuery("");
      window.scrollTo({top:0, behavior:"instant"});
    }
    function shortcut(e: KeyboardEvent) {
      if (search.current && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen(true);
        requestAnimationFrame(() => search.current?.focus());
      }
    }
    window.addEventListener("hashchange", navigate);
    window.addEventListener("keydown", shortcut);
    return () => {
      window.removeEventListener("hashchange", navigate);
      window.removeEventListener("keydown", shortcut);
      clearTimeout(timer.current);
    };
  }, []);

  async function copy(value: string, id: string) {
    try {
      await navigator.clipboard.writeText(value);
      setFeedback({id, text:"Copied"});
    } catch {
      setFeedback({id, text:"Copy failed"});
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setFeedback({id:"", text:""}), 2200);
  }
  const label = (id: string, fallback: string) => feedback.id === id ? feedback.text : fallback;

  return <div className="rp-docs" data-testid="page-docs">
    <DocsHeader home={!guide} section={guide?.section} active={active}/>
    {!guide ? <DocsHome entries={guides} copy={copy} label={label}/> :
      <div className={reader ? "rp-docs-layout guide-reader" : "rp-docs-layout"}>
        <div className="rp-docs-index">
          <button className="rp-docs-index-toggle" aria-expanded={open} aria-controls="rp-docs-navigation" onClick={()=>setOpen(!open)}>
            Browse documentation <ChevronDown size={18}/>
          </button>
          <nav id="rp-docs-navigation" className={open ? "rp-docs-nav is-open" : "rp-docs-nav"} aria-label="Documentation">
            <label className="rp-docs-search"><Search size={17}/>
              <input ref={search} type="search" aria-label="Search documentation" placeholder="Search guides and APIs" value={query}
                onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{
                  if(e.key==="Escape") setQuery("");
                  if(e.key==="Enter" && filtered.length) window.location.hash=filtered[0].id;
                }}/>
            </label>
            {sections.map(section => {
              const items = filtered.filter(g => g.section === section);
              return items.length ? <div className="rp-docs-nav-group" key={section}>
                <p>{section}</p>
                {items.map(item=><a key={item.id} href={"#"+item.id} onClick={()=>setOpen(false)}
                  aria-current={item.id===active?"location":undefined}>{item.title}</a>)}
              </div> : null;
            })}
            {!filtered.length && <p role="status">No matching guides.</p>}
          </nav>
        </div>
        <main className="rp-docs-content" key={active}>
          <div className="guide-toolbar">
            <span><a href="#home">Docs</a> / {guide.section}</span>
            <button className="rp-docs-copy" onClick={()=>copy(window.location.href,"link")}>{label("link","Copy link")}</button>
            <button className="rp-docs-copy" onClick={()=>copy("# "+guide.title+"\n\n"+guide.body.replace(/\]\(#/g,"](https://pay.railor.xyz/docs#"),"markdown")}>
              <Copy size={14}/>{label("markdown","Copy Markdown")}
            </button>
          </div>
          <article className="guide-body">
            <h1>{guide.title}</h1>
            {endpoint && <div className="api-route"><b data-method={endpoint[1]}>{endpoint[1]}</b><code>{endpoint[2]}</code>
              <button aria-label="Copy endpoint URL" onClick={()=>copy("https://pay.railor.xyz"+endpoint[2],"url")}>{label("url","Copy URL")}</button>
            </div>}
            {(reader ? chapters : [guide.body]).map((chapter, i) => {
              const [heading, ...lines] = chapter.split("\n");
              const text = i ? lines.join("\n") : endpoint ? chapter.slice(endpoint[0].length).replace(/^ · /,"") : chapter;
              const hasSdk = quickstart && text.includes("**Node.js**") && text.includes("**Python**");
              const intro = hasSdk ? text.slice(0,text.indexOf("**Node.js**")) : "";
              const example = hasSdk ? (runtime === "Node.js" ? text.slice(text.indexOf("**Node.js**"),text.indexOf("**Python**")) : text.slice(text.indexOf("**Python**"))) : text;
              return <section key={i} id={"chapter-"+i} className={reader ? "reader-part" : undefined}>
              {i>0 && <h2>{(quickstart || manual) && <span>{i}</span>}{heading}</h2>}
              {hasSdk && <><p>{intro}</p><div className="sdk-switch" role="group" aria-label="Choose SDK">
                {["Node.js","Python"].map(lang => <button key={lang} aria-pressed={runtime===lang} onClick={()=>setRuntime(lang)}>{lang}</button>)}
              </div></>}
              <Markdown components={{
              h4: ({children}) => <h2>{children}</h2>,
              img: ({src, alt, title}) => src ? <DocScreen src={src} alt={alt ?? ""} label={title ?? undefined}/> : null,
              p: ({children, node}) => node?.children.length === 1 && (node.children[0] as {tagName?: string}).tagName === "img" ? <>{children}</> : <p>{children}</p>,
              pre: ({children}) => <div className="guide-code">{children}</div>,
              code: ({className, children, node}) => {
                if (!className) return <code>{children}</code>;
                const key = "code-" + i + runtime + node?.position?.start.line;
                return <>
                  <div>{className.replace("language-","")}
                    <button onClick={()=>copy(String(children).trimEnd(),key)}>{label(key,"Copy code")}</button>
                  </div>
                  <pre tabIndex={0}><code>{children}</code></pre>
                </>;
              },
              }}>{example}</Markdown>
              </section>;
            })}
          </article>
          {reader && (!endpoint || wide) && <aside className="guide-side">
            {samples.length ? samples.map(([,language,code], i) => <div className="guide-code" key={i}>
              <div>{language==="json" ? "200 · Response" : language==="bash" ? "Request · cURL" : "Request · JavaScript"}
                <button onClick={()=>copy(code,"sample"+i)}>{label("sample"+i,"Copy code")}</button>
              </div>
              <pre tabIndex={0}><code>{code}</code></pre>
            </div>) : <>
              {chapters.length>1 && <nav aria-label="On this page">
                <b>On this page</b>
                {chapters.slice(1).map((chapter,i)=><button key={i} onClick={()=>document.getElementById("chapter-"+(i+1))?.scrollIntoView({block:"start"})}>
                  {chapter.split("\n")[0]}
                </button>)}
              </nav>}
              <div className="setup-links"><b>Workspace setup</b>
                <a href="/dashboard/settings#wallets">Receiving wallet <ArrowRight size={15}/></a>
                <a href="/developers/api-keys">API keys <ArrowRight size={15}/></a>
                <a href="/developers/webhooks">Webhooks <ArrowRight size={15}/></a>
              </div>
            </>}
          </aside>}
          <details className="rp-docs-help" onToggle={e=>setHelp(e.currentTarget.open)}>
            <summary>Ask about the docs</summary>
            {help && <ArcAskBar mode="docs" className="rp-docs-assistant"/>}
          </details>
          <nav className="guide-pager" aria-label="Adjacent guides">
            {index>0 && <a href={"#"+guides[index-1].id}><ArrowLeft size={16}/>{guides[index-1].title}</a>}
            {guides[index+1] && <a href={"#"+guides[index+1].id}>{guides[index+1].title}<ArrowRight size={16}/></a>}
          </nav>
          <div className="sr-only" role="status">{feedback.text}</div>
        </main>
      </div>}
    <Footer/>
  </div>;
}
