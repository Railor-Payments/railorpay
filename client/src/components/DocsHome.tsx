import { useEffect, useRef, useState } from "react";
import { ArrowRight, BookOpen, Code2, Copy, Home, LayoutDashboard, Search, Sparkles, Webhook, X } from "lucide-react";
import { AI_SETUP_PROMPT } from "@/lib/aiSetupPrompt";
import { ArcAskBar } from "./ArcAskBar";
import { PaymentArt, examples } from "./PaymentArt";
import "./docs-home.css";

const tools = [
  ["Quickstart","introduction"],["API reference","payments"],["Webhooks","webhooks"],
  ["Products","products"],["Metadata","metadata-guide"],["Error codes","error-codes"],["Changelog","changelog"]
];

export function DocsHeader({home,section,active}:{home:boolean;section?:string;active?:string}) {
  return <header className="dev-top">
    <div className="dev-width">
      <div className="dev-bar">
        <a className="dev-logo" href="/" aria-label="Railor Pay home"><img src="/brand/railor-pay-light.svg" alt="Railor Pay"/></a>
        <a href="#home">Docs</a>
        <a className="dev-support" href="/#contact">Support</a>
        <a className="dev-dashboard" href="/dashboard">Dashboard <ArrowRight size={15}/></a>
      </div>
      <nav aria-label="Developer resources">
        <a href="#home" aria-current={home?"page":undefined}><Home/> Home</a>
        <a href="#introduction" aria-current={section==="Getting started"?"page":undefined}><BookOpen/> Quickstart</a>
        <a href="#account-setup" aria-current={section==="Using Railor Pay"?"page":undefined}><LayoutDashboard/> Guides</a>
        <a href="#payments" aria-current={section==="Payments API"?"page":undefined}><Code2/> Payments API</a>
        <a href="#webhooks" aria-current={section==="Webhooks and fulfillment"?"page":undefined}><Webhook/> Webhooks</a>
        <a href="#error-codes" aria-current={active==="error-codes"?"page":undefined}>Error codes</a>
        <a href="#introduction">SDKs</a>
      </nav>
    </div>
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
  return <main className="dev-home">
    <section className="dev-hero">
      <div className="dev-width">
        <svg className="dev-ribbons" aria-hidden="true" viewBox="0 0 680 330">
          {Array.from({length:75},(_,i)=><path key={i} d={`M-10 ${310-i} C170 ${330-i*4} 160 ${20+i*3} 324 ${65+i*2} S540 ${350-i*5} 730 ${18-i}`} stroke={i<34?"#68c4ff":"#7effda"} fill="none" opacity=".46" strokeWidth=".9"/>)}
          {[[163,88,-19],[336,172,13],[468,45,20]].map(([x,y,r])=><g key={x} transform={`translate(${x},${y}) rotate(${r})`}>
            <rect width="96" height="114" rx="8" fill="#e5f6ff"/>
            <rect x="12" y="15" width="26" height="7" rx="3" fill="#478be0"/>
            {[40,53,66,79].map(n=><path d={`M12 ${n}h${n===79?39:70}`} stroke="#9cbdea" strokeWidth="3" key={n}/>)}
            <text x="12" y="101" fill="#2c62a1" fontSize="11" fontFamily="monospace">{x===163?"POST /api":x===336?"200 OK":"USDC"}</text>
          </g>)}
        </svg>
        <div className="dev-find">
          <h1>Explore the docs</h1>
          <div className="dev-search"><Search size={20}/><input ref={input} aria-label="Search guides and API endpoints" placeholder="Search guides and APIs" value={query}
            onChange={e=>{setAsk(false);setQuery(e.target.value)}} onKeyDown={e=>{
              if(e.key==="Escape")setQuery("");
              if(e.key==="Enter"&&query.trim()&&results.length)window.location.hash=results[0].id;
            }}/>
            {query?<button aria-label="Clear search" onClick={()=>{setQuery("");input.current?.focus()}}><X size={18}/></button>:<kbd>Ctrl K</kbd>}
          </div>
          {query.trim()&&<div className="dev-results">{results.length?results.map(entry=><a key={entry.id} href={"#"+entry.id}>{entry.title}<ArrowRight size={15}/></a>):<p>No matches. Try “payment” or “webhook”.</p>}</div>}
          <button className="dev-ask" aria-expanded={ask} onClick={()=>{setQuery("");setAsk(!ask)}}><Sparkles size={16}/>{ask?"Close assistant":"Ask the docs assistant"}</button>
          {ask&&<div className="dev-answer"><ArcAskBar mode="docs"/></div>}
        </div>
      </div>
    </section>
    <div className="dev-width">
      <section className="dev-prompt" aria-labelledby="dev-prompt-title">
        <div>
          <span><Sparkles size={15}/> Fastest setup</span>
          <h2 id="dev-prompt-title">Add Railor Pay with one prompt</h2>
          <p>Paste it into Claude Code, Cursor, Codex or ChatGPT inside your project. It installs the SDK, adds checkout and a verified webhook, and asks you to put your key in <code>.env</code>.</p>
        </div>
        <div>
          <button onClick={()=>copy(AI_SETUP_PROMPT,"ai-setup")}><Copy size={16}/><span aria-live="polite">{label("ai-setup","Copy setup prompt")}</span></button>
          <a href="#ai-setup">Read the prompt <ArrowRight size={14}/></a>
        </div>
      </section>
      <h2>Run your business</h2>
      <p>Step-by-step guides for the dashboard, with example screens.</p>
      <div className="dev-manual">{manual.map(([id,title,copyText,shot])=>
        <a key={id} href={"#"+id}><img src={"/docs/screens/"+shot+".webp"} alt="" loading="lazy"/><b>{title} <ArrowRight size={14}/></b><small>{copyText}</small></a>
      )}</div>
      <h2>Start an integration</h2>
      <p>Open a guide or copy a prompt for your coding assistant.</p>
      <div className="dev-guides">{examples.filter(e=>e.kind!=="qr").map(item=>
        <article key={item.kind}>
          <a href={"#"+item.doc}><PaymentArt kind={item.kind}/>{item.title} <ArrowRight size={14}/></a>
          <button onClick={()=>copy(item.prompt,"prompt-"+item.kind)}><Copy size={14}/><span aria-live="polite">{label("prompt-"+item.kind,"Copy prompt")}</span></button>
        </article>
      )}</div>
      <div className="dev-tools"><h2>Developer tools</h2>{tools.map(([title,id])=><a key={id} href={"#"+id}>{title}</a>)}</div>
      <div className="dev-files"><a href="/llms.txt">AI documentation index ↗</a><a href="/llms-full.txt">Full Markdown reference ↗</a></div>
      <a className="dev-legacy" href="#migrate-to-railor-pay">Formerly ArcPay Systems · Read the migration guide →</a>
    </div>
  </main>;
}
