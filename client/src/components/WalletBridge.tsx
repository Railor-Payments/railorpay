import {formatUnits,parseUnits} from "viem";
import { useEffect, useRef, useState } from "react";
import { useAccount } from "wagmi";
import type { Address, EIP1193Provider } from "viem";
import type { BridgeResult } from "@circle-fin/bridge-kit";
import { networks, prepareBridge } from "@/lib/bridge/eoaBridge";
import { ArrowLeft, ArrowRight, ArrowUpRight } from "lucide-react";
import { TokenLogo } from "@/components/TokenLogo";
import { Track } from "@/components/rail/Track";
import "@/styles/bridge.css";

const chainIcon=(chain:string)=>"/brand/"+(chain.startsWith("Solana")?"chains/solana.svg":chain.startsWith("Base")?"chains/base.svg":chain.startsWith("Ethereum")?"chains/ethereum.svg":"arc-icon.png");

export default function WalletBridge({address,test,back,initialSource,target="Arc",order}:{order?:{amount:string;before:()=>Promise<void>;complete:(recipient:string)=>void};target?:string;initialSource?:string;address:Address;test:boolean;back?:()=>void}) {
  const {connector}=useAccount();
  const chains=test?networks.test:networks.live;
  const receiverChain=chains.find(c=>c.split("_")[0]===target) ?? chains[0];
  const key="railorpay:bridge:"+address+":"+test;
  const [result,setResult]=useState<BridgeResult|null>(() => {
    try {return JSON.parse(localStorage.getItem(key)||"null")} catch {return null}
  });
  const resume=!!result && result.state!=="success" && result.steps.some(step=>step.txHash && /burn/i.test(step.name));
  const [source,setSource]=useState<string>(resume?result.source.chain.chain:(chains.find(c=>c.split("_")[0]===initialSource)??chains[0]));
  const [destination,setDestination]=useState<string>(resume?result.destination.chain.chain:back?receiverChain:chains[1]);
  const [amount,setAmount]=useState(resume?result.amount:order?.amount??"");
  const [signedQuote,setSignedQuote]=useState("");
  const [quote,setQuote]=useState("");
  const [solanaAccount,setSolanaAccount]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  useEffect(()=>{
    if(!busy)return;
    const prevent=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue=true};
    window.addEventListener("beforeunload",prevent);
    return ()=>window.removeEventListener("beforeunload",prevent);
  },[busy]);
  const reviewed=useRef(false);
  useEffect(()=>{
    if(order && !resume && !reviewed.current){
      reviewed.current=true;
      void run();
    }
  },[]);
  async function run(){
    if(busy)return;
    setBusy(true);
    setError("");
    try {
      if(resume && !destination.startsWith("Solana") && (result.destination.recipientAddress ?? result.destination.address).toLowerCase()!==address.toLowerCase())throw new Error("Reconnect the original destination wallet.");
      const provider=await connector?.getProvider() as EIP1193Provider;
      if(!provider)throw new Error("Reconnect your wallet.");
      if(order && !resume) await order.before();
      const prepare=(value:string)=>prepareBridge(provider,address,test,source,destination,value,resume ? (destination.startsWith("Solana") ? result.destination.recipientAddress ?? result.destination.address : result.source.address) : quote ? solanaAccount : undefined);
      const bridge=await prepare(amount);
      setSolanaAccount(bridge.solanaAccount ?? "");
      if(!quote && !resume){
        if(order && !source.startsWith("Solana") && !destination.startsWith("Solana")){
          const exact=await bridge.estimateExact().catch(()=>null);
          if(exact){
          if(!exact.quote || parseUnits(exact.amountReceived,6)!==parseUnits(order.amount,6))throw new Error("Cannot quote the full checkout amount.");
          setSignedQuote(exact.quote);
          setQuote(exact.feeTotal+" USDC · Wallet debit "+exact.totalDebit+" USDC");
          return;
          }
        }
        let estimate=await bridge.estimate();
        if(order){
          const net=parseUnits(order.amount,6);
          let gross=net;
          for(let i=0;i<4;i++){
            if(estimate.fees.some(f=>f.error || f.amount==null || f.token!=="USDC"))throw new Error("Cannot estimate the full bridge fee.");
            const needed=net+estimate.fees.reduce((sum,f)=>sum+parseUnits(f.amount!,6),BigInt(0));
            if(needed<=gross)break;
            if(i===3)throw new Error("Bridge fees changed. Request a new quote.");
            gross=needed;
            estimate=await (await prepare(formatUnits(gross,6))).estimate();
          }
          setAmount(formatUnits(gross,6));
        }
        if(estimate.fees.some(f=>f.error || f.amount===null))throw new Error("Unable to estimate bridge fees.");
        setQuote(estimate.fees.map(f=>f.amount+" "+f.token).join(" + ")||"0 USDC");
        return;
      }
      const next=resume ? await bridge.retry(result) : signedQuote ? await bridge.sendExact(signedQuote) : await bridge.send();
      setResult(next);
      setQuote("");
      setSignedQuote("");
      if(next.state==="success")setAmount("");
      else if(order)setAmount(order.amount);
      try {localStorage.setItem(key,JSON.stringify(next,(_,v)=>typeof v==="bigint"?v.toString():v))} catch {setError("Transfer history could not be saved on this device.")}
      if(next.state==="success" && order){
        if(resume)back?.();
        else order.complete(destination.startsWith("Solana")?bridge.solanaAccount!:address);
      }
    }catch(e){
      if(order && !resume){setQuote("");setSignedQuote("");setAmount(order.amount)}
      setError((e instanceof Error?e.message:"Transfer unavailable").slice(0,280));
    }finally{setBusy(false)}
  }
  if(back && resume && destination!==receiverChain)return <div className="bridge"><p className="bridge-note">Finish the pending transfer in your merchant dashboard first.</p><button type="button" className="btn btn-line" onClick={back}><ArrowLeft size={16}/>Back to checkout</button></div>;
  const waiting="Connect Phantom or Solflare during review.";
  return <div className="bridge">
    {back && <button type="button" className="bridge-back" disabled={busy} onClick={back}><ArrowLeft size={16}/>Back to checkout</button>}
    <fieldset disabled={busy||resume||!!order} onChange={()=>{setQuote("");setSignedQuote("");setSolanaAccount("");setError("")}}>
      <div className="bridge-ends">
        <label className="bridge-end"><span>From</span><img width="28" height="28" src={chainIcon(source)} alt=""/><select value={source} onChange={e=>{if(e.target.value===destination)setDestination(chains.find(c=>c!==destination&&!c.startsWith("Ethereum"))!);setSource(e.target.value)}}>
          {chains.filter(c=>!back||c!==receiverChain).map(c=><option key={c} value={c}>{c.replace("_"," ")}</option>)}
        </select></label>
        <ArrowRight size={18} aria-hidden/>
        <label className="bridge-end"><span>To</span><img width="28" height="28" src={chainIcon(destination)} alt=""/><select disabled={!!back} value={destination} onChange={e=>setDestination(e.target.value)}>
          {chains.filter(c=>c!==source&&!c.startsWith("Ethereum")).map(c=><option key={c} value={c}>{c.replace("_"," ")}</option>)}
        </select></label>
      </div>
      <label className="bridge-amount"><span>Amount in USDC</span><input value={amount} onChange={e=>setAmount(e.target.value)} inputMode="decimal" placeholder="0.00"/><em><TokenLogo currency="USDC" size={22}/>USDC</em></label>
    </fieldset>
    <dl className="bridge-rows">
      {source.startsWith("Solana")&&<div data-stack><dt>{test?"Solana Devnet":"Solana Mainnet"} wallet</dt><dd className={solanaAccount?"mono":undefined}>{solanaAccount||waiting}</dd></div>}
      <div data-stack><dt>Receiving wallet</dt><dd className={destination.startsWith("Solana")&&!solanaAccount?undefined:"mono"}>{destination.startsWith("Solana") ? solanaAccount||waiting : address}</dd></div>
      <div><dt>Route</dt><dd>Circle CCTP, {source.startsWith("Arc")?"standard transfer":"fast transfer requested"}</dd></div>
      {quote && <div><dt>Estimated fees</dt><dd className="num">{quote}</dd></div>}
    </dl>
    {source.startsWith("Solana")&&<p className="bridge-note">You need SOL for gas and an EVM wallet to receive USDC.</p>}
    {destination.startsWith("Solana")&&<p className="bridge-note">Keep SOL for network fees.</p>}
    {quote && <p className="bridge-note">Network gas is extra. Review all wallet requests.</p>}
    <button type="button" className="btn" disabled={busy} data-busy={busy} onClick={run}>
      {busy?<><Track count={9} run/>Working…</>:resume?"Resume transfer":quote?order?"Bridge & pay "+order.amount+" USDC":"Bridge "+amount+" USDC":order?"Review bridge & payment":"Review transfer"}
    </button>
    <div role="status" className="bridge-status">
      {busy && <p>Keep this page open. Check your wallet for requests.</p>}
      {error && <p className="bridge-alert">{error} Check wallet activity before retrying.</p>}
      {result && <div className="bridge-last"><p><b>Last transfer</b><span className="num">{result.amount} USDC</span><span className="lamp" data-tone={result.state==="success"?"ok":result.state==="error"?"bad":"wait"}>{result.state}</span></p>
        {result.steps.map((step,i)=><p key={i}><span>{step.name}</span><span className="lamp" data-tone={step.state==="success"?"ok":step.state==="error"?"bad":"wait"}>{step.state}</span>{step.explorerUrl?.startsWith("https://")&&<a target="_blank" rel="noreferrer" href={step.explorerUrl} aria-label={"View "+step.name+" transaction"}><ArrowUpRight size={16}/></a>}</p>)}
      </div>}
    </div>
  </div>
}
