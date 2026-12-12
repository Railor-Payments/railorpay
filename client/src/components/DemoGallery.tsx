import { useId, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, Pause, Play, Link2, ScanLine, ReceiptText, Code2, Webhook } from "lucide-react";
import { demos } from "../../../video/demos.mjs";
import "./tour.css";

const steps = [
  { film:0, name:"Create a checkout", copy:"Choose USDC or EURC, enter the amount and share a link with your customer." },
  { film:1, name:"Your customer pays", copy:"They open the checkout, connect a wallet and approve the transfer on Arc." },
  { film:4, name:"Receive the funds", copy:"Check the receipt in your workspace. On a 100 USDC sale, you receive 99.50 USDC after the platform fee." }
];
const features = [
  {film:3, icon:ReceiptText, name:"Invoices", title:"Bill a client by email.", copy:"Itemize a project and send an invoice. Follow its status from the moment you send it until payment arrives.", href:"/dashboard/invoices", cta:"Create an invoice"},
  {film:2, icon:ScanLine, name:"QR codes", title:"Turn a scan into a sale.", copy:"Display your QR at the counter or on a screen. Customers scan with their phone to open your checkout.", href:"/dashboard/qr-codes", cta:"Open QR codes"},
  {film:0, icon:Link2, name:"Payment links", title:"Sell from a message.", copy:"Share a hosted checkout in an email, chat or proposal. Your customer can pay without installing your app.", href:"/dashboard/payment-links", cta:"Create a link"},
  {film:5, icon:Code2, name:"Checkout API", title:"Build payments into your app.", copy:"Create a payment on your server and send customers to the checkout URL returned by the API.", href:"#integration", cta:"See sample code"},
  {film:6, icon:Webhook, name:"Webhooks", title:"Keep orders in sync.", copy:"Verify the signed event, confirm payment status through the API and mark the order as paid in your system.", href:"/docs", cta:"Read the docs"}
];

function Reel({film,next,chapter,select,reading=false}:{film:number;next:()=>void;chapter?:number;select?:(index:number)=>void;reading?:boolean}) {
  const caption=useId();
  const video = useRef<HTMLVideoElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const [paused,pause] = useState(()=>matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [visible,show] = useState(false);
  const demo = demos[film];
  const src = "/demos/"+demo.id;
  useEffect(()=>{
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => pause(motion.matches);
    const observer = new IntersectionObserver(([entry])=>show(entry.intersectionRatio>=.3),{threshold:[0,.3]});
    observer.observe(video.current!);
    motion.addEventListener("change",sync);
    return ()=>{observer.disconnect();motion.removeEventListener("change",sync)};
  },[]);
  useEffect(()=>{
    const el=video.current!;
    if (bar.current) bar.current.style.transform="scaleX(0)";
    el.load();
  },[film]);
  useEffect(()=>{
    const el=video.current!;
    if(visible && !paused && !reading) void el.play().catch(err=>{if(err.name!=="AbortError") pause(true)});
    else el.pause();
  },[visible,paused,film,reading]);
  return <div className="reel-wrap"><figure className="tour-reel">
    <video ref={video} src={src+".mp4"} poster={src+".jpg"} muted playsInline preload="none"
      onTimeUpdate={e=>{const el=e.currentTarget;if(bar.current && el.duration) bar.current.style.transform="scaleX("+el.currentTime/el.duration+")"}}
      onEnded={next} aria-label={demo.title} aria-describedby={caption}/>
    <figcaption className="sr-only" id={caption}>{demo.steps.join(". ")}</figcaption>
    <button aria-label={paused?"Play walkthrough":"Pause walkthrough"} onClick={()=>pause(!paused)}>{paused?<Play size={17}/>:<Pause size={17}/>}</button>
    {chapter===undefined&&<div><span ref={bar}/></div>}
  </figure>
  {chapter!==undefined&&select&&<div className="story-rail">
    <div className="story-meter" role="group" aria-label="Feature chapters">
      {features.map((item,index)=><button type="button" key={item.name}
        aria-label={"Show "+item.name} title={item.name} aria-current={chapter===index?"step":undefined}
        onClick={()=>{if(index===chapter&&video.current)video.current.currentTime=0;else select(index)}}>
        <span><i ref={index===chapter?bar:undefined} style={{transform:index<chapter?"scaleX(1)":"scaleX(0)"}}/></span>
      </button>)}
    </div>
    <div className="story-controls">
      <span>0{chapter+1} / 0{features.length}</span>
      <button type="button" onClick={()=>select((chapter+features.length-1)%features.length)} aria-label="Previous feature"><ArrowLeft size={18}/></button>
      <button type="button" onClick={next} aria-label="Next feature"><ArrowRight size={18}/></button>
    </div>
  </div>}
  </div>
}

export function DemoGallery(){
  const [step,setStep]=useState(0);
  const [tab,setTab]=useState(0);
  const feature=features[tab];
  const [hover,setHover]=useState(false);
  const [focused,setFocused]=useState(false);
  const FeatureIcon=feature.icon;
  return <>
    <section id="videos" className="pay-width tour">
      <p className="pay-label">From checkout to settlement</p>
      <h2>How Railor Pay works</h2>
      <div className="tour-grid">
        <div className="tour-steps">{steps.map((item,index)=>
          <button key={item.name} aria-pressed={step===index} onClick={()=>setStep(index)}>
            <span>0{index+1}</span><strong>{item.name}</strong>
            <span className="tour-copy"><span>{item.copy}</span></span>
          </button>)}</div>
        <Reel film={steps[step].film} next={()=>setStep((step+1)%steps.length)}/>
      </div>
    </section>
    <section id="product" className="feature-stage">
      <div className="pay-width tour">
        <p className="pay-label">Merchant toolkit</p>
        <h2>Railor Pay features</h2>
        <div className="tour-grid">
          <Reel chapter={tab} select={setTab} reading={hover||focused} film={feature.film} next={()=>setTab((tab+1)%features.length)}/>
          <div key={feature.name} className="feature-text">
            <div className="story-label"><FeatureIcon size={19}/>{feature.name}</div>
            <h3>{feature.title}</h3><p>{feature.copy}</p>
            <a href={feature.href} onMouseEnter={()=>setHover(true)} onMouseLeave={()=>setHover(false)} onFocus={()=>setFocused(true)} onBlur={()=>setFocused(false)}>{feature.cta} <ArrowUpRight size={17}/></a>
          </div>
        </div>
      </div>
    </section>
  </>;
}
