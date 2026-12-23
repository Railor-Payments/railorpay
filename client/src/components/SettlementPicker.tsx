import type { CSSProperties } from "react";
import { Check } from "lucide-react";
import { destinations, type Destination } from "@shared/settlement";
import { Input } from "@/components/ui/input";

const networks = {
  USDC:["Arc","arc-icon.png"], EURC:["Arc","arc-icon.png"],
  USDC_BASE:["Base","chains/base.svg"], USDC_SOLANA:["Solana","chains/solana.svg"]
};

/** Which coin and network the money lands on. */
export function SettlementPicker({value,choose,wallet,setWallet,test,error}:{
  value?:Destination;choose:(d:Destination)=>void;wallet?:string;setWallet:(s:string)=>void;test:boolean;error?:string;
}) {
  return <fieldset className="grid min-w-0 gap-3">
    <legend className="mb-2.5 text-[.9375rem] font-medium">Where should this payment settle?</legend>
    <div className="tiles" style={{"--tile":"150px"} as CSSProperties}>{destinations.map(d=>{
      const selected=value===d;
      const [name,image]=networks[d];
      return <button type="button" key={d} aria-pressed={selected} onClick={()=>choose(d)}>
        <img width="26" height="26" className="rounded-full" alt="" src={"/brand/"+image}/>
        <span><b>{d==="EURC"?"EURC":"USDC"}</b><small>{name}</small></span>
        {selected&&<Check size={18}/>}
      </button>
    })}</div>
    {value==="USDC_SOLANA" && <label className="grid gap-2 text-[.9375rem] font-medium">Solana receiving wallet
      <Input className="font-mono" value={wallet??""} onChange={e=>setWallet(e.target.value)} required pattern="[1-9A-HJ-NP-Za-km-z]{32,44}" placeholder="Owner address, not a token account" autoComplete="off"/>
    </label>}
    <p className="hint">{value?"Customers pay into your "+networks[value][0]+" wallet.":"Choose the currency and network you want to receive."}{test?" Test funds.":""}</p>
    {error&&<p role="alert" className="wrong">Choose a settlement destination.</p>}
  </fieldset>
}
