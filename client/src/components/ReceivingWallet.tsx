import { useState } from "react";
import { parseReceivingAddress } from "@shared/receivingAddress";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSignMessage } from "wagmi";
import { ConnectWalletButtonCustom } from "./ConnectWalletButton";
import { useWalletProviderReady } from "@/lib/WalletProviderContext";
import { Pane, CopyLine } from "@/components/desk/parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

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
  const saved = data.receivingAddress;
  return <Pane id="receiving-wallet" title={saved ? "Receiving address" : "Where should payments go?"} note={saved ? "Saved for Arc and Base payments. Your sign-in stays the same." : "Your public address on Arc and Base. You do not need to connect a wallet."}>
    <div className="form">
      {saved ? <div role="status"><CopyLine text={saved} label="Copy address"/></div>
        : !review ? <form className="form" onSubmit={event => {
          event.preventDefault();
          if (!address) return setError("Enter a valid, non-zero 0x address. Check the spelling and capitalization.");
          setError("");
          setReview(true);
        }}>
          <label className="grid gap-2 text-[.9375rem] font-medium" htmlFor="pay-recipient">Receiving address
            <Input id="pay-recipient" className="font-mono" autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="0x…" required
              value={input} aria-invalid={!!error} onChange={event => { setInput(event.target.value); setError(""); }}/></label>
          <div><Button type="submit">Review address</Button></div>
        </form> : <>
          <p className="address-check"><code>{address}</code></p>
          <p className="text-[var(--text-2)]">Check every character and confirm you control this address. You cannot replace it here after saving. Transfers to the wrong address may be lost.</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save receiving address"}</Button>
            <Button type="button" variant="ghost" disabled={busy} onClick={() => { setReview(false); setError(""); }}>Edit address</Button>
          </div>
        </>}
      {error && <p role="alert" className="wrong">{error}</p>}
      {(!review || saved) && <details className="fold">
        <summary>{saved ? "Verify this address with a wallet (optional)" : "Or connect a wallet"}</summary>
        <div className="form">
          <p className="hint">Sign a message to prove the wallet is yours. You can keep signing in by email.</p>
          {isReady ? <LinkWallet expected={saved}/> : <p className="hint">Loading wallet options…</p>}
        </div>
      </details>}
    </div>
  </Pane>;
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
  return <ConnectWalletButtonCustom>{({account,mounted,openConnectModal,openAccountModal})=><div className="flex flex-wrap items-center gap-2">
    <Button type="button" variant="outline" disabled={!mounted||busy} onClick={account?()=>link(account.address):openConnectModal}>
      {busy?"Waiting for signature…":account?"Verify "+account.displayName:"Connect receiving wallet"}
    </Button>
    {account && <Button type="button" variant="ghost" onClick={openAccountModal}>Change wallet</Button>}
    {error && <p role="alert" className="wrong w-full">{error}</p>}
  </div>}</ConnectWalletButtonCustom>;
}
