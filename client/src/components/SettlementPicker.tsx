import { destinations, type Destination } from "@shared/settlement";
import { Check } from "lucide-react";

const networks = {
  USDC:["Arc","arc-icon.png"], EURC:["Arc","arc-icon.png"],
  USDC_BASE:["Base","chains/base.svg"], USDC_SOLANA:["Solana","chains/solana.svg"]
};
export function SettlementPicker({value,choose,wallet,setWallet,test,error}:{
  value?:Destination;choose:(d:Destination)=>void;wallet?:string;setWallet:(s:string)=>void;test:boolean;error?:string;
}) {
  return <fieldset className="grid min-w-0 gap-2">
    <legend className="mb-2 text-sm font-semibold">Where should this payment settle?</legend>
    <div className="grid grid-cols-2 gap-2">{destinations.map(d=>{
      const selected=value===d;
      const [name,image]=networks[d];
      return <button type="button" key={d} aria-pressed={selected} onClick={()=>choose(d)}
        className={"flex items-center gap-2 rounded-xl border px-3 py-3 text-left transition-colors focus-visible:ring-2 focus-visible:ring-primary "+(selected?"border-primary bg-primary/5":"border-border bg-background/70 hover:border-primary/50")}>
        <img width="24" height="24" className="rounded-full" alt="" src={"/brand/"+image}/>
        <span className="grid text-sm font-medium">{d==="EURC"?"EURC":"USDC"}<small className="text-muted-foreground">{name}</small></span>
        {selected&&<Check size={16} className="ml-auto text-primary"/>}
      </button>
    })}</div>
    {value==="USDC_SOLANA" && <label className="grid gap-1 text-sm">Solana receiving wallet
      <input className="w-full min-w-0 rounded-lg border bg-background p-2" value={wallet??""} onChange={e=>setWallet(e.target.value)} required pattern="[1-9A-HJ-NP-Za-km-z]{32,44}" placeholder="Owner address, not a token account" autoComplete="off"/>
    </label>}
    <p className="text-xs text-muted-foreground">{test?"Test funds":"Live funds"} · {value?"Customers pay into your "+networks[value][0]+" wallet.":"Choose the currency and network you want to receive."}</p>
    {error&&<p role="alert" className="text-sm text-destructive">Choose a settlement destination.</p>}
  </fieldset>
}
