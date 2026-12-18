import {formatUnits,parseUnits} from "viem";
import { useEffect, useRef, useState } from "react";
import { useAccount } from "wagmi";
import type { Address, EIP1193Provider } from "viem";
import type { BridgeResult } from "@circle-fin/bridge-kit";
import { networks, prepareBridge } from "@/lib/bridge/eoaBridge";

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
  if(back && resume && destination!==receiverChain)return <p>Finish the pending transfer in your merchant dashboard first. <button onClick={back}>Back to checkout</button></p>;
  return <>
    {back && <button type="button" className="underline justify-self-start" disabled={busy} onClick={back}>← Back to checkout</button>}
    <fieldset disabled={busy||resume||!!order} onChange={()=>{setQuote("");setSignedQuote("");setSolanaAccount("");setError("")}} className="grid gap-4">
      <label>From<span className="rp-asset-select">{!source.startsWith("Arc")&&<img className="rp-token" width="20" height="20" src={source.startsWith("Solana")?"/brand/chains/solana.svg":source.startsWith("Base")?"/brand/chains/base.svg":"/brand/chains/ethereum.svg"} alt=""/>}<select value={source} onChange={e=>{if(e.target.value===destination)setDestination(chains.find(c=>c!==destination&&!c.startsWith("Ethereum"))!);setSource(e.target.value)}}>
        {chains.filter(c=>!back||c!==receiverChain).map(c=><option key={c} value={c}>{c.replace("_"," ")}</option>)}
      </select></span></label>
      <label>To<select disabled={!!back} value={destination} onChange={e=>setDestination(e.target.value)}>
        {chains.filter(c=>c!==source&&!c.startsWith("Ethereum")).map(c=><option key={c} value={c}>{c.replace("_"," ")}</option>)}
      </select></label>
      <label>Amount in USDC<input value={amount} onChange={e=>setAmount(e.target.value)} inputMode="decimal" placeholder="0.00"/></label>
    </fieldset>
    {source.startsWith("Solana")&&<p className="text-sm break-all">{test?"Solana Devnet":"Solana Mainnet"} · {solanaAccount||"Connect Phantom or Solflare during review."} You need SOL for gas and an EVM wallet to receive USDC.</p>}
    <p className="text-sm break-all">Receiving wallet<br/>{destination.startsWith("Solana") ? solanaAccount||"Connect Phantom or Solflare during review. Keep SOL for network fees." : address}</p>
    <p className="text-sm">Circle CCTP · {source.startsWith("Arc")?"Standard transfer":"Fast transfer requested"}</p>
    {quote && <p>Estimated fees · {quote}. Network gas is extra. Review all wallet requests.</p>}
    <button type="button" className="pay-primary disabled:opacity-60" disabled={busy} onClick={run}>
      {busy?"Working…":resume?"Resume transfer":quote?order?"Bridge & pay "+order.amount+" USDC":"Bridge "+amount+" USDC":order?"Review bridge & payment":"Review transfer"}
    </button>
    <div role="status" className="text-sm break-words">
      {busy && <p>Keep this page open. Check your wallet for requests.</p>}
      {error && <p>{error} Check wallet activity before retrying.</p>}

      {result && <><strong>Last transfer · {result.amount} USDC · {result.state}</strong>
        {result.steps.map((step,i)=><p key={i}>{step.name} · {step.state} {step.explorerUrl?.startsWith("https://")&&<a className="underline" target="_blank" rel="noreferrer" href={step.explorerUrl}>View transaction ↗</a>}</p>)}
      </>}
    </div>
  </>
}

