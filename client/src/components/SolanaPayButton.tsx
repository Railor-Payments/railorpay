import {useState,useRef,useEffect} from "react";
import {ArrowUpRight} from "lucide-react";
import {Track} from "@/components/rail/Track";
import type {SolPayment} from "@/lib/bridge/solanaPayment";
import {solanaApps,solanaWallet} from "@/lib/bridge/solanaWallet";

interface Attempt {txHash:string;payerWallet:string;lastValidBlockHeight?:number}

export function SolanaPayButton({payment,email,refresh,onPending,funded,clear}:{funded:string;clear:()=>void;payment:SolPayment; email:string;refresh:()=>void;onPending:(pending:boolean)=>void}) {
  const key="railorpay:sol:"+payment.id;
  const read=():Attempt|null=>JSON.parse(localStorage.getItem(key)||"null");
  const [attempt,setAttempt]=useState<Attempt|null>(()=>{try{return read()}catch{return null}});
  const [status,setStatus]=useState("");
  const [error,setError]=useState("");
  const active=useRef(false);
  const checked=useRef(false);
  const [needsApp,setNeedsApp]=useState(false);
  useEffect(()=>{
    // Wallets add themselves shortly after the page loads.
    const timer=setTimeout(()=>setNeedsApp(!solanaWallet() && matchMedia("(pointer: coarse)").matches),600);
    return ()=>clearTimeout(timer);
  },[]);
  function forget(){localStorage.removeItem(key);setAttempt(null);onPending(false)}
  useEffect(()=>{
    if(attempt && !checked.current){checked.current=true;void run(undefined,true);return}
    if(funded){clear();void run(funded)}
  },[funded]);
  async function run(expected?:string,verifyOnly=false){
    if(active.current)return;
    active.current=true;
    setError("");
    try{
      const processOrder=async()=>{
        let saved=read()??attempt;
        if(!saved && verifyOnly)return;
        if(!saved){
          setStatus("Review in your wallet");
          const {signOrder,PaymentRefused}=await import("@/lib/bridge/solanaPayment");
          const order=await signOrder(payment,expected);
          saved=order.attempt;
          localStorage.setItem(key,JSON.stringify(saved));
          setAttempt(saved);
          onPending(true);
          setStatus("Submitting transaction");
          // Tell the server first, so the order completes even if this page closes.
          await fetch(`/api/payments/${payment.id}/attempt`,{method:"POST",keepalive:true,headers:{"Content-Type":"application/json"},
            body:JSON.stringify({payerWallet:saved.payerWallet,txHash:saved.txHash,customerEmail:email||undefined}),signal:AbortSignal.timeout(4000)}).catch(()=>undefined);
          try{await order.send()}catch(e){
            if(e instanceof PaymentRefused)forget();
            throw e;
          }
        }
        setStatus("Waiting for Solana finality…");
        for(let n=0;n<15;n++){
          await new Promise(resolve=>setTimeout(resolve,2600));
          const response=await fetch("/api/payments/submit-tx",{method:"POST",headers:{"Content-Type":"application/json"},
            body:JSON.stringify({...saved,paymentId:payment.id,customerEmail:email||undefined,sendCheckoutEmail:!!email})});
          if(response.ok){refresh();return}
          if(response.status!==425)throw new Error((await response.json()).error || "Check your transaction.");
        }
        const {neverLanded}=await import("@/lib/bridge/solanaPayment");
        if(await neverLanded(payment.isTest,saved).catch(()=>false)){
          forget();
          throw new Error("This transaction expired before Solana accepted it, so no money moved. You can pay again.");
        }
        throw new Error("Still waiting. Check the same transaction again shortly.");
      };
      if(navigator.locks)await navigator.locks.request(key,processOrder);
      else await processOrder();
    }catch(e){
      const text=e instanceof Error?e.message:"";
      // The Solana library reports a failed request as "502 Bad Gateway: {...}".
      setError(/^\d{3} |failed to fetch/i.test(text)?"Solana could not be reached. Try again shortly.":text||"Unable to confirm the transaction.");
    }
    finally{setStatus("");active.current=false}
  }
  return <>
    <p className="till-help">Use Phantom or Solflare. One approval covers both transfers. Keep SOL for network fees and any new token accounts.</p>
    {needsApp && !attempt && <p className="till-help">On a phone, open this checkout inside your wallet app: {solanaApps(window.location.href).map((app,i)=><span key={app.name}>{i>0 && " or "}<a className="text-link" href={app.href}>{app.name}</a></span>)}.</p>}
    <button type="button" className="btn till-act" disabled={!!status} data-busy={!!status} onClick={()=>run()}>{status && <Track count={9} run/>}{status || (attempt?"Check transaction":"Pay with Solana")}</button>
    {attempt && <a className="text-link till-tx" target="_blank" rel="noreferrer" href={"https://explorer.solana.com/tx/"+attempt.txHash+(payment.isTest?"?cluster=devnet":"")}>View transaction <ArrowUpRight size={16}/></a>}
    {error && <p role="alert" className="till-alert">{error}</p>}
  </>;
}
