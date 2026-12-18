import { useState } from "react";
import { parseReceivingAddress } from "@shared/receivingAddress";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSignMessage } from "wagmi";
import { ConnectWalletButtonCustom } from "./ConnectWalletButton";
import { useWalletProviderReady } from "@/lib/WalletProviderContext";
import "@/pages/workspace.css";

type Workspace = { walletAddress?: string; receivingAddress?: string };

export function ReceivingWallet() {
  const { data } = useQuery<Workspace>({ queryKey: ["/api/merchants"] });
  const cache = useQueryClient();
  const { isReady } = useWalletProviderReady();
  const [input, setInput] = useState("");
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const address = parseReceivingAddress(input);

  async function save() {
    if (!review || !address || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/merchant/receiving-address", {
        method: "POST", headers: {"Content-Type":"application/json"},
        body: JSON.stringify({address, confirmed:true}),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to save this address.");
      cache.setQueryData<Workspace>(["/api/merchants"], old => old && ({...old, receivingAddress: result.receivingAddress}));
      void cache.invalidateQueries({queryKey:["/api/auth/me"]});
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!data || data.walletAddress) return null;
  return <section id="receiving-wallet" className="mb-5 min-w-0 rounded-2xl border bg-card p-5 scroll-mt-24">
    <h2 className="font-semibold">{data.receivingAddress ? "Receiving address" : "Choose where to receive payments"}</h2>
    {data.receivingAddress ? <div role="status">
      <p className="my-3 rounded-lg bg-muted p-3 font-mono text-sm break-all">{data.receivingAddress}</p>
      <p className="text-sm text-muted-foreground">Saved for Arc and Base payments. Your sign-in method stays the same.</p>
    </div> : <>
      <p className="my-2 text-sm text-muted-foreground">Enter your public address for Arc and Base payments. No wallet connection or signature required.</p>
      {!review ? <form className="mt-5 grid gap-2" onSubmit={event => {
        event.preventDefault();
        if (!address) return setError("Enter a valid, non-zero 0x address. Check the spelling and capitalization.");
        setError("");
        setReview(true);
      }}>
        <label className="text-sm font-medium" htmlFor="pay-recipient">Receiving address</label>
        <input id="pay-recipient" className="w-full min-w-0 rounded-lg border bg-background px-3 py-3 font-mono text-base"
          autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="0x…" required
          value={input} aria-invalid={!!error} onChange={e => { setInput(e.target.value); setError(""); }}/>
        <button className="rp-action justify-self-start" type="submit">Review address</button>
      </form> : <div className="mt-4 grid gap-3">
        <strong className="break-all rounded-lg bg-muted p-3 font-mono text-sm">{address}</strong>
        <p className="text-sm">Check every character and confirm you control this address. You cannot replace it here after saving. Transfers to the wrong address may be lost.</p>
        <div className="flex flex-wrap items-center gap-4">
          <button className="rp-action" type="button" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save receiving address"}</button>
          <button type="button" className="text-sm font-semibold underline underline-offset-4" disabled={busy} onClick={() => { setReview(false); setError(""); }}>Edit address</button>
        </div>
      </div>}
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
    </>}
    {!review || data.receivingAddress ? <details className="mt-5 border-t pt-4">
      <summary className="cursor-pointer text-sm font-medium">{data.receivingAddress ? "Verify this address with a wallet (optional)" : "Or connect a wallet"}</summary>
      <p className="my-3 text-sm text-muted-foreground">Sign a message to verify wallet ownership. You can keep signing in by email.</p>
      {isReady ? <LinkWallet expected={data.receivingAddress}/> : "Loading wallet options…"}
    </details> : null}
  </section>;
}

function LinkWallet({expected}:{expected?:string}){
  const {signMessageAsync}=useSignMessage();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function link(address:string){
    if (expected && expected.toLowerCase() !== address.toLowerCase()) return setError("Connect the wallet matching your saved address.");
    setBusy(true);
    setError("");
    async function post(path:string,body:object){
      const response=await fetch("/api/auth/"+path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      const result=await response.json();
      if(!response.ok) throw new Error(result.error || "Could not link wallet.");
      return result;
    }
    try {
      const {message}=await post("wallet-challenge",{address,link:true});
      const signature=await signMessageAsync({message});
      const result=await post("wallet-login",{address,message,signature});
      if(result.linked) location.reload();
    } catch(e){setError(e instanceof Error ? e.message.split("\n")[0] : "Try again.");}
    finally{setBusy(false);}
  }
  return <ConnectWalletButtonCustom>{({account,mounted,openConnectModal,openAccountModal})=><>
    <button className="rp-action" disabled={!mounted||busy} onClick={account?()=>link(account.address):openConnectModal}>
      {busy?"Waiting for signature…":account?"Verify "+account.displayName:"Connect receiving wallet"}
    </button>
    {account && <button className="ml-3 text-sm" onClick={openAccountModal}>Change wallet</button>}
    {error && <p role="alert">{error}</p>}
  </>}</ConnectWalletButtonCustom>
}
