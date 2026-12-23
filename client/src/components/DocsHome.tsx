import { useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, Copy, Search, Sparkles, X } from "lucide-react";
import { AI_SETUP_PROMPT } from "@/lib/aiSetupPrompt";
import { ArcAskBar } from "./ArcAskBar";
import { PaymentArt, examples } from "./PaymentArt";
import { useReveal } from "./rail/motion";
import "@/styles/docs.css";

const tools = [
  ["Quickstart","introduction"],["API reference","payments"],["Webhooks","webhooks"],
  ["Products","products"],["Metadata","metadata-guide"],["Error codes","error-codes"],["Changelog","changelog"]
];

export function DocsHeader({home,section,active}:{home:boolean;section?:string;active?:string}) {
  return <header className="docs-top">
    <div className="docs-bar">
      <a href="/" aria-label="Railor Pay home"><img src="/brand/railor-pay.svg" width="145" height="38" alt="Railor Pay"/></a>
      <a className="docs-word" href="#home">Docs</a>
      <a className="docs-support" href="/#contact">Support</a>
      <a className="nav-login" href="/dashboard">Dashboard</a>
    </div>
    <nav className="docs-tabs" aria-label="Developer resources"><div>
      <a href="#home" aria-current={home?"page":undefined}>Home</a>
      <a href="#introduction" aria-current={section==="Getting started"?"page":undefined}>Quickstart</a>
      <a href="#account-setup" aria-current={section==="Using Railor Pay"?"page":undefined}>Guides</a>
      <a href="#payments" aria-current={section==="Payments API"?"page":undefined}>Payments API</a>
      <a href="#webhooks" aria-current={section==="Webhooks and fulfillment"?"page":undefined}>Webhooks</a>
      <a href="#error-codes" aria-current={active==="error-codes"?"page":undefined}>Error codes</a>
      <a href="#introduction">SDKs</a>
    </div></nav>
  </header>;
}

const manual = [
  ["account-setup","Set up your account","Sign in, add a receiving address, go live.","getting-started"],
  ["payment-links-guide","Payment links","Create a checkout and share it anywhere.","links"],
  ["invoices-guide","Invoices","Bill a client with a Pay button.","invoice-page"],
  ["checkout-guide","Your checkout","What your customer sees and pays.","checkout"],
  ["transactions-guide","Payments and refunds","Track every payment and refund one.","transactions"],
  ["notifications-guide","Alerts","Know what needs attention.","bell"],
];

type Props = {
  entries: { id: string; title: string; keywords: string }[];
  copy: (value: string, id: string) => void;
  label: (id: string, fallback: string) => string;
};

export function DocsHome({entries,copy,label}:Props) {
  const [query,setQuery]=useState("");
  const [ask,setAsk]=useState(false);
  const input=useRef<HTMLInputElement>(null);
  useEffect(()=>{
    function shortcut(e:KeyboardEvent){
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){
        e.preventDefault();
        setAsk(false);
        requestAnimationFrame(()=>input.current?.focus());
      }
    }
    window.addEventListener("keydown",shortcut);
    return ()=>window.removeEventListener("keydown",shortcut);
  },[]);
  const results=entries.filter(entry=>query.trim().toLowerCase().split(/\s+/).every(word=>
    (entry.title+" "+entry.keywords).toLowerCase().includes(word))).sort((a,b)=>Number(b.title.toLowerCase().includes(query.trim().toLowerCase()))-Number(a.title.toLowerCase().includes(query.trim().toLowerCase()))).slice(0,6);
  const page=useRef<HTMLElement>(null);
  useReveal(page);
  return <main className="docs-home" ref={page}>
    <section className="docs-hero dark">
      <img src="/brand/scene/switch.webp" alt="" width="1920" height="1080"/>
      <div className="wrap">
        <h1>Explore the docs</h1>
        <div className="docs-find">
          <div className="docs-field"><Search size={20}/><input ref={input} aria-label="Search guides and API endpoints" placeholder="Search guides and APIs" value={query}
            onChange={e=>{setAsk(false);setQuery(e.target.value)}} onKeyDown={e=>{
              if(e.key==="Escape")setQuery("");
              if(e.key==="Enter"&&query.trim()&&results.length)window.location.hash=results[0].id;
            }}/>
            {query?<button aria-label="Clear search" onClick={()=>{setQuery("");input.current?.focus()}}><X size={18}/></button>:<kbd>Ctrl K</kbd>}
          </div>
          {query.trim()&&<div className="docs-results">{results.length?results.map(entry=><a key={entry.id} href={"#"+entry.id}>{entry.title}<ArrowRight size={15}/></a>):<p>No matches. Try “payment” or “webhook”.</p>}</div>}
        </div>
        <button className="btn btn-glass" aria-expanded={ask} onClick={()=>{setQuery("");setAsk(!ask)}}><Sparkles size={16}/>{ask?"Close assistant":"Ask the docs assistant"}</button>
        {ask&&<div className="docs-answer"><ArcAskBar mode="docs"/></div>}
      </div>
    </section>
    <section className="docs-prompt" aria-labelledby="dev-prompt-title"><div className="wrap">
      <div>
        <h2 id="dev-prompt-title">Add Railor Pay with one prompt</h2>
        <p>Paste it into Claude Code, Cursor, Codex or ChatGPT inside your project. It installs the SDK, adds checkout and a verified webhook, and asks you to put your key in <code>.env</code>.</p>
      </div>
      <div>
        <button className="btn" onClick={()=>copy(AI_SETUP_PROMPT,"ai-setup")}><Copy size={16}/><span aria-live="polite">{label("ai-setup","Copy setup prompt")}</span></button>
        <a className="text-link" href="#ai-setup">Read the prompt <ArrowRight size={14}/></a>
      </div>
    </div></section>
    <section className="band"><div className="wrap">
      <div className="head"><h2 data-reveal-lines><span>Run your business</span></h2><p>Step-by-step guides for the dashboard, with example screens.</p></div>
      <div className="docs-manual">{manual.map(([id,title,copyText,shot],i)=>
        <a key={id} href={"#"+id}><span data-reveal style={{"--d":i%3} as React.CSSProperties}><img src={"/images/docs/"+shot+".webp"} alt="" loading="lazy"/></span><b>{title} <ArrowRight size={16}/></b><small>{copyText}</small></a>
      )}</div>
    </div></section>
    <section className="band"><div className="wrap">
      <div className="head"><h2 data-reveal-lines><span>Start an integration</span></h2><p>Open a guide or copy a prompt for your coding assistant.</p></div>
      <div className="docs-guides">{examples.filter(e=>e.kind!=="qr").map(item=>
        <article key={item.kind} data-kind={item.kind}>
          <a href={"#"+item.doc}><PaymentArt kind={item.kind}/><b>{item.title} <ArrowRight size={16}/></b></a>
          <button onClick={()=>copy(item.prompt,"prompt-"+item.kind)}><Copy size={15}/><span aria-live="polite">{label("prompt-"+item.kind,"Copy prompt")}</span></button>
        </article>
      )}</div>
    </div></section>
    <section className="band"><div className="wrap docs-more">
      <h2>Developer tools</h2>
      <div>{tools.map(([title,id])=><a key={id} href={"#"+id}>{title}<ArrowRight size={16}/></a>)}
        <a href="/llms.txt">AI documentation index<ArrowUpRight size={16}/></a><a href="/llms-full.txt">Full Markdown reference<ArrowUpRight size={16}/></a>
        <a href="#migrate-to-railor-pay">Formerly ArcPay Systems: read the migration guide<ArrowRight size={16}/></a></div>
    </div></section>
  </main>;
}
