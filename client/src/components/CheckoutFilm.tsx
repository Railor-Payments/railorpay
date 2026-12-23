import { useEffect, useRef, useState, type FormEvent } from "react";
import { useReducedMotion } from "framer-motion";
import { ArrowRight, Check, RotateCcw, Wallet, ChevronDown, PenLine } from "lucide-react";
import { TokenLogo } from "@/components/TokenLogo";
import { checkoutAmounts, PLATFORM_FEE_BPS } from "@shared/checkoutFee";
import { Track } from "@/components/rail/Track";

const display = new Intl.NumberFormat("en-US",{minimumFractionDigits:2,maximumFractionDigits:6});
const rate = PLATFORM_FEE_BPS/100+"%";
const steps = ["Wallet","Arc","Receipt"];
const products = [
  {name:"Studio session",price:"100",code:"SS"},
  {name:"Design sprint",price:"1250",code:"DS"},
  {name:"Monthly plan",price:"29",code:"MP"},
];
function quote(amount:string){
  try {return checkoutAmounts(amount)} catch {return null}
}

export default function CheckoutFilm(){
  const [amount,setAmount]=useState("100");
  const [currency,setCurrency]=useState("USDC");
  const [order,setOrder]=useState(products[0]);
  const [stage,setStage]=useState(-1);
  const motionOff=useReducedMotion();
  const preview=useRef<HTMLElement>(null);
  const editor=useRef<HTMLInputElement>(null);
  const gross=amount.trim().replace(",",".");
  const values=quote(gross);
  const show=(value?:string)=>value?display.format(Number(value))+" "+currency:"—";
  const running=stage===0||stage===1;
  const done=stage===2;
  function submit(e:FormEvent){
    e.preventDefault();
    if(!values||running)return;
    setStage(motionOff?2:0);
    const rect=preview.current?.getBoundingClientRect();
    if(rect&&(rect.top<90||rect.bottom>innerHeight)){
      preview.current?.scrollIntoView({block:"center",behavior:motionOff?"instant":"smooth"});
    }
  }
  useEffect(()=>{
    if(!running)return;
    const timer=setTimeout(()=>setStage(stage+1),stage===0?1600:1900);
    return ()=>clearTimeout(timer);
  },[stage,running]);
  function edit(){
    setStage(-1);
    editor.current?.focus({preventScroll:true});
    editor.current?.scrollIntoView({block:"center",behavior:motionOff?"instant":"smooth"});
  }
  const heading=["Awaiting wallet approval","Confirming on Arc","Payment confirmed"][stage]||"Customer checkout";
  return <div className="try">
    <form className="try-form" onSubmit={submit}>
      <label className="field" htmlFor="lab-order">Sample order
        <span className="try-select"><select id="lab-order" className="box-input" value={order.code} onChange={e=>{
          const product=products.find(p=>p.code===e.target.value)!;
          setOrder(product);setAmount(product.price);setStage(-1);
        }}>{products.map(p=><option key={p.code} value={p.code}>{p.name}</option>)}</select><ChevronDown size={17}/></span>
      </label>
      <div className="field"><label htmlFor="demo-amount">Amount</label>
        <div className="box-input try-amount">
          <input id="demo-amount" ref={editor} inputMode="decimal" value={amount} maxLength={19} onChange={e=>{setAmount(e.target.value);setStage(-1)}} onFocus={e=>e.target.select()} aria-invalid={!values} aria-describedby={values?undefined:"lab-error"}/>
          <span className="segs" role="group" aria-label="Currency">{["USDC","EURC"].map(name=><button key={name} type="button" aria-pressed={currency===name} onClick={()=>{setCurrency(name);setStage(-1)}}><TokenLogo currency={name} size={18}/>{name}</button>)}</span>
        </div>
        {!values&&<p id="lab-error" role="alert">Enter a positive amount with up to 12 digits and 6 decimal places.</p>}
      </div>
      <dl aria-live="polite">
        <div><dt>Processing fee, {rate}</dt><dd className="num">{show(values?.fee)}</dd></div>
        <div><dt>Merchant receives</dt><dd className="num">{show(values?.net)}</dd></div>
      </dl>
      <button className="btn" disabled={!values||running}>
        {running?"Processing preview":done?"Replay payment":"Preview payment"}
        {done?<RotateCcw size={17}/>:<ArrowRight size={17}/>}
      </button>
      <small>No wallet required. No money moves.</small>
    </form>
    <section ref={preview} className="try-stage" data-paid={done} aria-label="Interactive payment preview">
      <img src="/brand/scene/signal-off.webp" alt="" loading="lazy" width="1280" height="1280"/>
      <img src="/brand/scene/signal.webp" alt="" loading="lazy" width="1280" height="1280" className="try-green"/>
      <div className="try-paper" data-stage={stage}>
        <header><b>Forma Studio</b><span><img src="/brand/arc-icon.png" width="18" height="18" alt=""/>Arc</span></header>
        <div role="status" aria-atomic="true">
          <span>{heading}</span>
          <strong className={"num"+(gross.length>8?" is-long":"")}>{values?display.format(Number(gross)):"—"} <small>{currency}</small></strong>
        </div>
        <Track count={36} wide filled={stage===0?11:stage===1?25:0} state={done?"ok":undefined}/>
        <ol aria-label="Payment steps">{steps.map((name,i)=>
          <li key={name} data-state={done||i<stage?"done":stage===i?"current":"idle"} aria-current={stage===i?"step":undefined}>{name}</li>)}</ol>
        <dl>
          <div><dt>Order</dt><dd>{order.name}</dd></div>
          <div><dt>{done?"Net received":"Payment method"}</dt><dd>{done?<span className="num try-net"><Check size={16}/>{show(values?.net)}</span>:<><Wallet size={16}/>Wallet</>}</dd></div>
        </dl>
        <footer>
          {running?<button type="button" onClick={()=>setStage(2)}>Skip to receipt <ArrowRight size={14}/></button>:
           done?<button type="button" onClick={edit}><PenLine size={14}/>Try another amount</button>:
           <span>Simulated payment</span>}
        </footer>
      </div>
    </section>
  </div>
}
