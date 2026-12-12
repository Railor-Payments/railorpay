import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSignMessage } from "wagmi";
import { ConnectWalletButtonCustom } from "./ConnectWalletButton";
import { useWalletProviderReady } from "@/lib/WalletProviderContext";

export function ReceivingWallet() {
  const {data} = useQuery<{walletAddress?:string}>({queryKey:["/api/merchants"]});
  const {isReady} = useWalletProviderReady();
  if (!data || data.walletAddress) return null;
  return <section id="receiving-wallet" className="mb-5 rounded-2xl border bg-card p-5">
    <h2 className="font-semibold">Choose where to receive payments</h2>
    <p className="text-sm text-muted-foreground my-2">Connect your business wallet and sign a message to verify ownership. Keep using email to sign in.</p>
    {isReady ? <LinkWallet/> : "Loading wallet options…"}
  </section>;
}

function LinkWallet(){
  const {signMessageAsync}=useSignMessage();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function link(address:string){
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
