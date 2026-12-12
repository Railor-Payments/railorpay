import { useEffect, useRef, useState, type FormEvent } from "react";
import { useReducedMotion } from "framer-motion";
import { ArrowRight, Check, RotateCcw, Wallet, ArrowDownLeft, ChevronDown, Sparkles, PenLine } from "lucide-react";
import { TokenLogo } from "@/components/TokenLogo";
import { checkoutAmounts, PLATFORM_FEE_BPS } from "@shared/checkoutFee";
import "./checkout-film.css";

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
function Arc(){
  return <span className="lab-arc"><img src="/brand/arc-icon.png" width="20" height="20" alt=""/>Arc</span>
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
  return <div className="rp-demo">
    <form className="rp-demo-phone" onSubmit={submit}>
      <div className="lab-top"><strong>Payment details</strong><span>Sandbox</span></div>
      <label htmlFor="lab-order">Sample order</label>
      <div className="lab-order">
        <select id="lab-order" value={order.code} onChange={e=>{
          const product=products.find(p=>p.code===e.target.value)!;
          setOrder(product);setAmount(product.price);setStage(-1);
        }}>{products.map(p=><option key={p.code} value={p.code}>{p.name}</option>)}</select>
        <ChevronDown size={16}/>
      </div>
      <label htmlFor="demo-amount">Amount</label>
      <div className="lab-value">
        <input id="demo-amount" ref={editor} inputMode="decimal" value={amount} maxLength={19} onChange={e=>{setAmount(e.target.value);setStage(-1)}} onFocus={e=>e.target.select()} aria-invalid={!values} aria-describedby={values?undefined:"lab-error"}/>
        <div className="lab-token"><TokenLogo currency={currency} size={21}/>
        <select aria-label="Currency" value={currency} onChange={e=>{setCurrency(e.target.value);setStage(-1)}}><option>USDC</option><option>EURC</option></select><ChevronDown size={14}/></div>
      </div>
      {!values&&<p id="lab-error" role="alert">Enter a positive amount with up to 12 digits and 6 decimal places.</p>}
      <dl aria-live="polite">
        <div><dt>Processing fee · {rate}</dt><dd>{show(values?.fee)}</dd></div>
        <div><dt>Merchant receives</dt><dd>{show(values?.net)}</dd></div>
      </dl>
      <button className="lab-submit" disabled={!values||running}>
        {running?"Processing preview…":done?"Replay payment":"Preview payment"}
        {done?<RotateCcw size={18}/>:running?<span className="lab-spinner"/>:<ArrowRight size={18}/>}
      </button>
      <small>No wallet required. No money moves.</small>
    </form>
    <section ref={preview} className="lab-stage" aria-label="Interactive payment preview">
      <div className="lab-paper">
        <div className="lab-merchant"><img src="/brand/railor-pay.svg" alt="Railor Pay" width="115"/><Arc/></div>
        <div className="lab-center" role="status" aria-atomic="true">
          <div className="lab-emblem" data-busy={running} data-paid={done} key={stage}>
            {done?<Check size={30}/>:stage===1?<img src="/brand/arc-icon.png" alt="" width="35"/>:stage===0?<Wallet size={26}/>:<TokenLogo currency={currency} size={45}/>}
          </div>
          <span>{heading}</span>
          <strong className={gross.length>8?"lab-long":""}>{values?display.format(Number(gross)):"—"} <small>{currency}</small></strong>
        </div>
        <div className="lab-rip"/>
        <dl>
          <div><dt>Merchant</dt><dd>Forma Studio</dd></div>
          <div><dt>Order</dt><dd>{order.name}</dd></div>
          <div><dt>{done?"Net received":"Payment method"}</dt><dd>{done?<span className="lab-net"><ArrowDownLeft size={16}/>{show(values?.net)}</span>:<><Wallet size={16}/>Wallet</>}</dd></div>
        </dl>
        <ol className="lab-path" aria-label="Payment steps">{steps.map((name,i)=>
          <li key={name} data-state={done||i<stage?"done":stage===i?"current":"idle"} aria-current={stage===i?"step":undefined}>
            <i>{done||i<stage?<Check size={12}/>:i+1}</i>{name}
          </li>)}</ol>
      </div>
      <div className="lab-secondary">
        {running?<button type="button" onClick={()=>setStage(2)}>Skip to receipt <ArrowRight size={14}/></button>:
         done?<button type="button" onClick={edit}><PenLine size={14}/>Try another amount</button>:
         <span><Sparkles size={14}/> Live preview · Simulated payment</span>}
      </div>
    </section>
  </div>
}
