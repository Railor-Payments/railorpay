import { SolanaPayButton } from "@/components/SolanaPayButton";
import { isSolana } from "@shared/settlement";
import { ScanCheckout, PayMethodTabs, defaultPayMethod, type PayMethod } from "@/components/ScanCheckout";
import { TokenLogo } from "@/components/TokenLogo";
import type { CheckoutBrand } from "@shared/checkoutBrand";
import { lazy, Suspense, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useParams } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { useAccount, usePublicClient, useSignMessage, useSwitchChain, useWriteContract } from "wagmi";
import { formatUnits, isAddress, parseAbi, parseUnits, type Address, type Hash, type Hex } from "viem";
import { ArrowRight, ArrowUpRight, BadgeCheck, Check, ChevronDown, Printer, ShieldCheck, Wallet, Zap } from "lucide-react";
import { ConnectWalletButtonCustom } from "@/components/ConnectWalletButton";
import { useWalletProviderReady } from "@/lib/WalletProviderContext";
import type { Payment } from "@shared/schema";
import { formatTokenAmount, shortAddress, tokenAmountPattern } from "@/lib/payment-display";
import { checkoutAuthorizationMessage, checkoutIntentMessage } from "@shared/checkoutFee";
import { CheckoutFrame, Payee } from "@/components/CheckoutFrame";
import { Track } from "@/components/rail/Track";

const UsdtFunding = lazy(()=>import("@/components/UsdtFunding"));
const fundingAddress=import.meta.env.VITE_ETHEREUM_CCTP_FUNDING_ADDRESS;
const WalletBridge = lazy(() => import("@/components/WalletBridge"));

const transferAbi = parseAbi(["function transfer(address to, uint256 amount) returns (bool)"]);
const hashPattern = /^0x[0-9a-f]{64}$/i;

type PublicPayment = Pick<Payment, "id" | "amount" | "currency" | "status" | "description" | "merchantWallet" |
  "metadata" | "isTest" | "expiresAt" | "txHash" | "platformFee" | "netMerchantAmount"> & {
  checkoutBrand?: CheckoutBrand | null;
  checkoutProject?: { domain: string | null; soldBy: string | null } | null;
  merchantProfile?: { businessName: string; logoUrl: string | null } | null;
  platformFeeInfo?: { wallet: string | null; rate: number; feeAmount: string; netMerchantAmount: string } | null;
  checkoutUnavailableReason?: string | null;
  chainId?: number;
  chainName?: string;
  tokenAddress?: string;
  totalAmount?: string;
  merchantFeeAmount?: string;
  explorerLink?: string;
};

interface PaymentAttempt { payer: Address; feeHash?: Hash; merchantHash?: Hash; payerSignature?: Hex; intentSignature?: Hex }
const signaturePattern = /^0x(?:[0-9a-f]{2})+$/i;
interface LineItem { name: string; price?: number | string; quantity?: number; imageUrl?: string; uploadedImageUrl?: string }

function readDetails(metadata: string | null | undefined) {
  try {
    const parsed = JSON.parse(metadata || "{}");
    const items = Array.isArray(parsed?.products)
      ? parsed.products.filter((item: LineItem | null) => typeof item?.name === "string") as LineItem[]
      : [];
    const rawImages = parsed?.productImages ?? parsed?.productImage ?? parsed?.images ?? [];
    const images = (Array.isArray(rawImages) ? rawImages : [rawImages]).filter((url): url is string => typeof url === "string" && !!url.trim());
    const supportEmail = parsed?.businessDetails?.supportEmail;
    return { items, images, supportEmail: typeof supportEmail === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supportEmail) ? supportEmail : null };
  } catch {
    return { items: [], images: [], supportEmail: null };
  }
}

function readAttempt(key: string): PaymentAttempt | null {
  try {
    const attempt = JSON.parse(localStorage.getItem(key) || "null");
    if (!attempt || !isAddress(attempt.payer) || (!hashPattern.test(attempt.feeHash) && !hashPattern.test(attempt.merchantHash) && !signaturePattern.test(attempt.intentSignature))) return null;
    return {
      payer: attempt.payer,
      feeHash: hashPattern.test(attempt.feeHash) ? attempt.feeHash : undefined,
      merchantHash: hashPattern.test(attempt.merchantHash) ? attempt.merchantHash : undefined,
      payerSignature: signaturePattern.test(attempt.payerSignature) ? attempt.payerSignature : undefined,
      intentSignature: signaturePattern.test(attempt.intentSignature) ? attempt.intentSignature : undefined,
    };
  } catch {
    return null;
  }
}

/** This browser has already sent money for the order. */
function hasStarted(key: string, id: string) {
  try { return !!readAttempt(key)?.merchantHash || !!localStorage.getItem("railorpay:sol:" + id); } catch { return false; }
}

function money(amount: string, currency: string) {
  return `${formatTokenAmount(amount)} ${currency}`;
}

function amountsForReceipt(payment: PublicPayment) {
  const fee = payment.platformFee;
  const net = payment.netMerchantAmount;
  if (payment.status !== "confirmed" || !fee || !net || ![fee, net, payment.amount].every(n => tokenAmountPattern.test(n))) return null;
  const total = parseUnits(fee, 6) + parseUnits(net, 6);
  const surcharge = total - parseUnits(payment.amount, 6);
  return {
    feeAmount: fee,
    netMerchantAmount: net,
    totalAmount: formatUnits(total, 6),
    merchantFeeAmount: surcharge > 0 ? formatUnits(surcharge, 6) : null,
  };
}

function Information({ title, children, loading = false }: { title: string; children?: ReactNode; loading?: boolean }) {
  return <CheckoutFrame><div className="till-note" aria-live="polite">
    {loading && <Track count={12} run/>}
    <h1>{title}</h1>{children}
  </div></CheckoutFrame>;
}

/** A state with nothing left to press: waiting, closed or unavailable. */
function Notice({ title, children, waiting = false }: { title: string; children: ReactNode; waiting?: boolean }) {
  return <div className="till-note" role={waiting ? "status" : undefined}>
    {waiting && <Track count={40} run wide/>}
    <h2>{title}</h2>{children}
  </div>;
}

function PaymentActions({ payment, storageKey, unavailable, receipt, refresh }: {
  payment: PublicPayment; storageKey: string; unavailable?: string | null; receipt: string | null; refresh: () => void;
}) {
  const { address, chainId } = useAccount();
  const { switchChainAsync } = useSwitchChain();
  const { writeContractAsync } = useWriteContract();
  const { signMessageAsync } = useSignMessage();
  const publicClient = usePublicClient({ chainId: payment.chainId });
  const [attempt, setAttempt] = useState(() => readAttempt(storageKey));
  const [email, setEmail] = useState("");
  const [useUsdt,setUseUsdt]=useState(false);
  const canSwapUsdt=!payment.isTest && payment.currency==="USDC" && fundingAddress && isAddress(fundingAddress);
  const [funding,setFunding] = useState(false);
  const sol=isSolana(payment.chainId);
  const [solPending,setSolPending]=useState(()=>{try{return !!localStorage.getItem("railorpay:sol:"+payment.id)}catch{return false}});
  const target = sol ? "Solana" : payment.chainId===8453 || payment.chainId===84532 ? "Base" : "Arc";
  const [origin,setOrigin] = useState(target);
  const bridging = !solPending && origin!==target && payment.currency==="USDC" && !attempt;
  const [working, setWorking] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const active = useRef(false);
  const targetChain = payment.chainId;
  const fee = payment.platformFeeInfo;
  const token = payment.tokenAddress;
  const merchant = payment.merchantWallet;
  const checkoutReady = targetChain && fee && token && merchant && (sol || (isAddress(token) && isAddress(merchant)));

  function saveAttempt(next: PaymentAttempt) {
    setAttempt(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* Keep the receipts in memory. */ }
  }

  async function checkOpen(){
    const latest=await fetch("/api/payments/"+encodeURIComponent(payment.id),{cache:"no-store"});
    if(!latest.ok) throw new Error("Cannot verify this order. Reload before paying.");
    const order:PublicPayment=await latest.json();
    if(order.status!=="created" || order.checkoutUnavailableReason || (order.expiresAt && Date.parse(String(order.expiresAt))<=Date.now()) ||
       order.chainId!==targetChain || order.tokenAddress!==token || order.merchantWallet!==merchant ||
       order.platformFeeInfo?.wallet!==fee?.wallet || order.platformFeeInfo?.netMerchantAmount!==fee?.netMerchantAmount ||
       order.platformFeeInfo?.feeAmount!==fee?.feeAmount){
      refresh();
      throw new Error("Order changed or closed. Check its current status before paying.");
    }
  }

  const resumed=useRef(false);
  useEffect(()=>{
    // Only resubmit existing proofs. Never initiate a transfer on page load.
    if(!resumed.current && attempt?.merchantHash && (attempt.payerSignature || attempt.intentSignature) && !unavailable && !active.current && publicClient && !submitted){
      resumed.current=true;
      void pay();
    }
  },[publicClient,unavailable,submitted]);
  const [funded,setFunded]=useState("");
  useEffect(()=>{
    if(!funded || sol || funding || bridging)return;
    setFunded("");
    if(address?.toLowerCase()!==funded.toLowerCase()){
      setError("Reconnect the funded wallet to pay.");
      return;
    }
    void pay();
  },[funded,sol,funding,bridging,address]);

  async function pay(event?: FormEvent) {
    event?.preventDefault();
    if (sol || bridging || active.current || unavailable || payment.status === "pending" || !checkoutReady || !publicClient) return;
    active.current = true;
    setError("");
    let current = readAttempt(storageKey) ?? attempt;

    async function waitForTransfer(hash: Hash) {
      let replacement: string | undefined;
      const receipt = await publicClient!.waitForTransactionReceipt({
        hash,
        timeout: 30_000,
        onReplaced: event => { replacement = event.reason; },
      });
      if (replacement === "replaced") {
        throw new Error("This wallet transaction was replaced. Check your wallet and contact payment support before retrying.");
      }
      return replacement !== "cancelled" && receipt.status === "success" ? receipt.transactionHash : null;
    }

    // Tell the server about each step, so the order completes even if this page closes.
    // It also answers with transfers it can see, so a lost page never leads to paying twice.
    async function remember(droppedTxHash?: Hash) {
      if (!current?.intentSignature) return;
      const response = await fetch(`/api/payments/${encodeURIComponent(payment.id)}/attempt`, {
        method: "POST", keepalive: true, headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payerWallet: current.payer, payerSignature: current.intentSignature, platformFeeTxHash: current.feeHash, txHash: current.merchantHash, customerEmail: email || undefined, droppedTxHash }),
      }).catch(() => null);
      if (!response?.ok) return;
      const known = await response.json().catch(() => null) as { platformFeeTxHash?: string | null; txHash?: string | null } | null;
      const feeHash = current.feeHash ?? (known?.platformFeeTxHash as Hash | null) ?? undefined;
      const merchantHash = current.merchantHash ?? (known?.txHash as Hash | null) ?? undefined;
      if (feeHash !== current.feeHash || merchantHash !== current.merchantHash) saveAttempt(current = { ...current, feeHash, merchantHash });
    }

    async function processPayment() {
      current = readAttempt(storageKey) ?? current;
      if(!current?.payerSignature && !(current?.merchantHash && current.intentSignature) && address && targetChain && chainId!==targetChain){
        setWorking("Switching to "+target);
        await switchChainAsync({chainId:targetChain});
      }
      if (!current?.merchantHash) {
        if (!address) throw new Error("Connect the payer wallet on the checkout network.");
        if (current && current.payer.toLowerCase() !== address.toLowerCase()) {
          throw new Error(`Reconnect the payer wallet (${shortAddress(current.payer)}) to resume your payment.`);
        }
        // The same checkout may also be open on a phone.
        setWorking("Checking payment status");
        await checkOpen();
        const feeWallet = fee!.wallet;
        const feeAmount = parseUnits(fee!.feeAmount, 6);
        if (feeAmount > BigInt(0) && (!feeWallet || !isAddress(feeWallet))) {
          throw new Error("The processing fee wallet is currently unavailable.");
        }

        current = current ?? { payer: address };
        if(!current.feeHash){
          const balance=await publicClient!.readContract({address:token as Address,abi:parseAbi(["function balanceOf(address) view returns (uint256)"]),functionName:"balanceOf",args:[address]});
          const total=feeAmount+parseUnits(fee!.netMerchantAmount,6);
          if(target==="Arc" && payment.currency==="USDC" && balance===total)throw new Error("Keep extra USDC on Arc to cover network gas before payment.");
          if(balance < total) throw new Error("Your "+target+" balance is below the checkout total. Check incoming funds before trying again.");
        }
        if (!current.intentSignature) {
          setWorking("Sign to start");
          const intentSignature = await signMessageAsync({ account: address, message: checkoutIntentMessage(payment.id, targetChain!, address) });
          current = { ...current, intentSignature };
          saveAttempt(current);
        }
        setWorking("Checking payment status");
        await remember();
      }
      if (current && !current.merchantHash) {
        const feeWallet = fee!.wallet;
        const feeAmount = parseUnits(fee!.feeAmount, 6);
        const transfer = (to: Address, amount: bigint) => writeContractAsync({
          address: token as Address, chainId: targetChain, account: address, abi: transferAbi,
          functionName: "transfer", args: [to, amount],
        });
        if (feeAmount > BigInt(0) && feeWallet) {
          let feeHash = current.feeHash;
          if (!feeHash) {
            setWorking("Approve the processing fee");
            feeHash = await transfer(feeWallet as Address, feeAmount);
            current = { ...current, feeHash };
            saveAttempt(current);
            void remember();
          }
          setWorking("Confirming the processing fee");
          const confirmedFeeHash = await waitForTransfer(feeHash);
          if (!confirmedFeeHash) {
            current = { ...current, feeHash: undefined };
            saveAttempt(current);
            await remember(feeHash);
            throw new Error("The fee transfer was cancelled or reverted. You can retry the payment.");
          }
          if (confirmedFeeHash !== feeHash) {
            current = { ...current, feeHash: confirmedFeeHash };
            saveAttempt(current);
          }
        }

        if(current.feeHash)await checkOpen();
        setWorking("Approve the merchant transfer");
        current = { ...current, merchantHash: await transfer(merchant as Address, parseUnits(fee!.netMerchantAmount, 6)) };
        saveAttempt(current);
        void remember();
      }

      let merchantHash = current?.merchantHash;
      if (!current || !merchantHash || !targetChain) throw new Error("The merchant transfer is missing.");
      if (!current.payerSignature && !current.intentSignature) {
        if (!address || address.toLowerCase() !== current.payer.toLowerCase()) {
          throw new Error(`Reconnect the payer wallet (${shortAddress(current.payer)}) on the checkout network to sign the confirmation.`);
        }
        setWorking("Confirming the merchant transfer");
        const confirmedMerchantHash = await waitForTransfer(merchantHash);
        if (!confirmedMerchantHash) {
          const dropped = merchantHash;
          current = { ...current, merchantHash: undefined };
          if (current.feeHash || current.intentSignature) { saveAttempt(current); await remember(dropped); }
          else {
            setAttempt(null);
            try { localStorage.removeItem(storageKey); } catch { /* Storage is optional. */ }
          }
          throw new Error("The merchant transfer was cancelled or reverted. You can resume the payment.");
        }
        merchantHash = confirmedMerchantHash;
        if (merchantHash !== current.merchantHash) {
          current = { ...current, merchantHash };
          saveAttempt(current);
        }

        setWorking("Sign the payment confirmation");
        const payerSignature = await signMessageAsync({
          account: address,
          message: checkoutAuthorizationMessage(payment.id, targetChain, merchantHash, current.feeHash),
        });
        current = { ...current, payerSignature };
        saveAttempt(current);
      }

      setWorking("Verifying payment on "+target);
      const signedAttempt=current;
      const submit = () => fetch("/api/payments/submit-tx", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentId: payment.id, txHash: signedAttempt.merchantHash, platformFeeTxHash: signedAttempt.feeHash,
          payerWallet: signedAttempt.payer, payerSignature: signedAttempt.payerSignature ?? signedAttempt.intentSignature, customerEmail: email || undefined, sendCheckoutEmail: !!email }),
      });
      let response = await submit();
      for(let n=0;response.status===425 && n<8;n++) {
        setWorking("Waiting for "+target+" confirmations");
        await new Promise(resolve=>setTimeout(resolve,3000));
        response=await submit();
      }
      const data = await response.json().catch(() => null);
      if (response.status === 425) throw new Error("Your transfer is awaiting confirmation. Check again shortly using the same transaction.");
      if (response.status === 422) throw new Error("Could not match these transfers. Keep the transaction details and contact support.");
      if (!response.ok) throw new Error(data?.error || "Unable to verify your payment. Check the same transaction again.");
      setSubmitted(true);
      refresh();
    }

    try {
      if (navigator.locks) {
        await navigator.locks.request(storageKey, { ifAvailable: true }, async (lock) => {
          if (!lock) throw new Error("This checkout is already open in another tab.");
          await processPayment();
        });
      } else await processPayment();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "";
      setError(/rejected|denied|cancelled/i.test(message) ? "Wallet approval was declined. You can resume from the last transfer."
        : /timed out|timeout/i.test(message)
          ? "Your transfer is awaiting confirmation. Resume when it appears in your wallet."
          : message.split("\n")[0] || "Could not complete checkout. Please try again.");
    } finally {
      active.current = false;
      setWorking("");
    }
  }

  if (submitted || payment.status === "pending") return <Notice title="Confirming payment" waiting><p>Checking the transaction. This page updates automatically.</p>
    {receipt && <a className="text-link" href={receipt} target="_blank" rel="noreferrer">View transaction <ArrowUpRight size={16} /></a>}</Notice>;

  if (unavailable || !checkoutReady) return <Notice title="Checkout unavailable">
    <p>{unavailable || "This checkout is missing payment instructions. Ask the merchant for a new link."}</p></Notice>;

  if(funding && address && payment.currency === "USDC" && !attempt) return <section className="till-fund">
    <h2>Bridge & pay</h2>
    <p className="till-help">Circle CCTP funds your {payment.chainName} wallet. Checkout then requests payment automatically. Keep enough for network gas and approve each step in your wallet.</p>
    <Suspense fallback={<button type="button" className="btn btn-line" onClick={()=>setFunding(false)}>Cancel loading bridge</button>}>
      {canSwapUsdt && useUsdt && origin==="Ethereum" && targetChain ?
        <UsdtFunding key={address} gateway={fundingAddress} payer={address} id={payment.id} chainId={targetChain} amount={payment.totalAmount??payment.amount}
          before={checkOpen} back={()=>{setFunding(false);setUseUsdt(false)}} complete={recipient=>{setFunding(false);setUseUsdt(false);setOrigin(target);setFunded(recipient)}}/> :
      <WalletBridge key={address} address={address} test={payment.isTest} initialSource={origin} target={target} order={{amount:payment.totalAmount??payment.amount,before:checkOpen,complete:recipient=>{setFunding(false);setOrigin(target);setFunded(recipient)}}} back={()=>{setFunding(false);setOrigin(target)}}/>}
    </Suspense>
  </section>;

  const busy = working && <Track count={9} run/>;
  return <form onSubmit={pay} className="till-form">
    {!attempt && !solPending && !working && payment.currency==="USDC" ? <fieldset className="till-from">
      <legend>Where is your USDC?</legend>
      <div role="group" aria-label="USDC source">{["Arc","Solana","Base","Ethereum"].map((name,i)=>
        <button type="button" key={name} onClick={()=>{setOrigin(name);setUseUsdt(false);setError("")}} aria-pressed={origin===name}>
          <img src={"/brand/"+["arc-icon.png","chains/solana.svg","chains/base.svg","chains/ethereum.svg"][i]} alt="" width="24" height="24"/>{name}
        </button>)}</div>
      {bridging?<p>{sol?"Connect the EVM source wallet first.":"Connect your "+target+" receiving wallet first."} Bridge USDC from {origin}{payment.isTest?(origin==="Solana"?" Devnet":" Sepolia"):""} with Circle CCTP, then pay the merchant on {target}. {origin==="Solana"||sol?"You’ll also need Phantom or Solflare.":""} Gas and bridge fees may apply.</p>:<p>Pay directly on {payment.chainName}.</p>}
      {canSwapUsdt && origin==="Ethereum" && <label className="till-check"><input type="checkbox" checked={useUsdt} onChange={e=>setUseUsdt(e.target.checked)}/>Swap Ethereum USDT to USDC in checkout</label>}
      {!payment.isTest && ((!canSwapUsdt && origin==="Ethereum") || origin==="Solana") && <details>
        <summary>Have USDT on {origin}?<ChevronDown size={16} aria-hidden/></summary>
        <p>Swap USDT for native USDC in the same wallet first. Check the exchange rate, fees and minimum received, then return here. The swap does not pay this order.</p>
        <a className="text-link" target="_blank" rel="noreferrer" href={origin==="Solana"?"https://jup.ag/swap/USDT-USDC":"https://app.uniswap.org/swap?chain=mainnet&inputCurrency=0xdac17f958d2ee523a2206206994597c13d831ec7&outputCurrency=0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48"}>Swap on {origin==="Solana"?"Jupiter":"Uniswap"} <ArrowUpRight size={16}/></a>
      </details>}
    </fieldset> : <div className="till-token">{payment.currency==="USDC"||payment.currency==="EURC"?<TokenLogo currency={payment.currency} size={28}/>:<Wallet size={20} />}<b>{payment.currency}</b><span>{payment.chainName || "Arc"}</span></div>}
    <label className="field"><span>Email receipt <i>optional</i></span><input type="email" name="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" disabled={!!working} /></label>
    {error && <p className="till-alert" role="alert">{error}</p>}
    {attempt?.feeHash && !attempt.merchantHash && <p className="till-help">Your fee transaction is saved. Continue with the same payer wallet.</p>}
    <div className="till-go">
    {sol && !bridging ? <SolanaPayButton funded={funded} clear={()=>setFunded("")} payment={payment} email={email} refresh={refresh} onPending={setSolPending}/> : attempt?.merchantHash && (attempt.payerSignature || attempt.intentSignature) ? <button type="submit" className="btn till-act" disabled={!!working} data-busy={!!working}>
      {working ? <>{busy}{working}</> : <>Check payment <ArrowRight size={18} /></>}</button>
    : <ConnectWalletButtonCustom>
      {({ mounted, account, openConnectModal }: { mounted: boolean; account?: unknown; openConnectModal: () => void }) => {
        if (!mounted) return <button className="btn till-act" disabled>Loading wallet…</button>;
        if (!account) return <button className="btn till-act" type="button" onClick={openConnectModal}>{sol?"Connect "+origin+" wallet":bridging?"Connect "+target+" wallet":"Connect wallet"} <ArrowRight size={18} /></button>;
        if(bridging)return <button type="button" className="btn till-act" onClick={()=>setFunding(true)}>{useUsdt?"Review USDT swap":"Review route from "+origin} <ArrowRight size={18}/></button>;

        return <button className="btn till-act" type="submit" disabled={!!working} data-busy={!!working}>
          {working ? <>{busy}{working}</> : <>
            {attempt?.merchantHash ? "Sign payment confirmation" : attempt ? "Resume payment" : `Pay ${money(payment.totalAmount ?? payment.amount, payment.currency)}`} <ArrowRight size={18} /></>}</button>;
      }}
    </ConnectWalletButtonCustom>}
    </div>

    <p className="till-help">{payment.isTest ? "Use testnet funds for this payment." : "Review the details in your wallet before signing."} {!sol && "Your wallet may ask for a free signature first, then separate transfer approvals. Network fees may apply."}</p>
  </form>;
}

function CheckoutContent({ id }: { id: string }) {
  const wallet = useWalletProviderReady();
  const key = `railor-pay:checkout:${id}`;
  // Like a UPI checkout: the QR is open on desktop, the wallet button on phones.
  // A payment already started in this browser resumes on the wallet tab.
  const [method,setMethod]=useState<PayMethod>(()=>readAttempt(key)?"wallet":defaultPayMethod());
  const [showOrder,setShowOrder]=useState(false);
  const scan = method==="scan";
  const started=hasStarted(key,id);
  const paymentQuery = useQuery<PublicPayment>({
    queryKey: [`/api/payments/${encodeURIComponent(id)}`],
    retry: false,
    refetchInterval: query => query.state.data?.status === "pending" ? 2500 : scan && query.state.data?.status==="created" ? 3500
      // A started payment can be completed by the server while this page waits.
      : hasStarted(key,id) && ["created","expired"].includes(query.state.data?.status ?? "") ? 8000 : false,
  });
  const payment = paymentQuery.data;
  const confirmed = payment?.status === "confirmed";
  useEffect(()=>{
    const previous=document.title;
    const icon=document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    const oldIcon=icon?.href;
    const oldType=icon?.type;
    if(payment?.checkoutBrand?.enabled && payment.merchantProfile?.businessName){
      if(icon){
        icon.type="";
        icon.href=payment.merchantProfile.logoUrl || "data:,";
      }
      document.title=payment.merchantProfile.businessName+(confirmed?" · Receipt":" · Checkout");
    }
    return ()=>{document.title=previous; if(icon && oldIcon){icon.href=oldIcon;icon.type=oldType||""}};
  },[payment?.checkoutBrand?.enabled,payment?.merchantProfile?.businessName,payment?.merchantProfile?.logoUrl,confirmed]);
  useEffect(() => {
    if (!confirmed) return;
    try { localStorage.removeItem(key); localStorage.removeItem("railorpay:sol:"+id); } catch { /* Storage is optional. */ }
  }, [confirmed, key, id]);

  // A transfer made in time still counts after the link closes, so let it finish.
  const finishing = !!payment && hasStarted(key, id) && (payment.status === "expired" ||
    payment.status === "created" && !!payment.expiresAt && Date.parse(String(payment.expiresAt)) <= Date.now());
  useEffect(() => {
    if (!finishing) return;
    const evm = readAttempt(key);
    let sol: { txHash?: string; payerWallet?: string } | null = null;
    try { sol = JSON.parse(localStorage.getItem("railorpay:sol:" + id) || "null"); } catch { /* Not a Solana payment. */ }
    const body = evm?.merchantHash ? { txHash: evm.merchantHash, platformFeeTxHash: evm.feeHash, payerWallet: evm.payer, payerSignature: evm.payerSignature ?? evm.intentSignature }
      : sol?.txHash && sol.payerWallet ? { txHash: sol.txHash, payerWallet: sol.payerWallet } : null;
    if (body) void fetch("/api/payments/submit-tx", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paymentId: id, ...body }) })
      .then(response => { if (response.ok) void paymentQuery.refetch(); }).catch(() => undefined);
  }, [finishing, id, key]);

  const { data: verification } = useQuery<{ verified: boolean }>({
    queryKey: ["/api/merchant/verification", payment?.merchantWallet],
    enabled: !!payment?.merchantWallet && isAddress(payment.merchantWallet),
    retry: false,
  });

  if (paymentQuery.isLoading) return <Information title="Opening checkout" loading />;
  if (!payment) return <Information title="Couldn’t open checkout"><p>Check the payment link or ask the merchant for a new one.</p>
    <button type="button" className="btn" onClick={() => void paymentQuery.refetch()}>Try again</button></Information>;

  const savedAmounts = amountsForReceipt(payment);
  const displayName = payment.merchantProfile?.businessName || shortAddress(payment.merchantWallet) || "Merchant";
  const total = payment.totalAmount ?? savedAmounts?.totalAmount ?? payment.amount;
  const merchantFeeAmount = payment.merchantFeeAmount ?? savedAmounts?.merchantFeeAmount;
  const details = readDetails(payment.metadata);
  const invalidStatus = !["created", "pending", "confirmed"].includes(payment.status);
  const expired = payment.status === "created" && !!payment.expiresAt && Date.parse(String(payment.expiresAt)) <= Date.now();
  const unavailable = invalidStatus ? "This payment is closed. Ask the merchant for a new payment link."
    : expired ? "This link has expired. Ask the merchant for a new payment link." : payment.checkoutUnavailableReason;
  const receipt = payment.explorerLink?.startsWith("https://") ? payment.explorerLink : null;

  const brand = payment.checkoutBrand?.enabled ? payment.checkoutBrand : null;

  const order = <>
    <section className="till-order" aria-labelledby="checkout-title">
      {!brand && <Payee name={displayName} logo={payment.merchantProfile?.logoUrl} verified={verification?.verified}/>}
      <p className="till-label">{confirmed ? "Amount paid" : "Total due"}{payment.isTest && <span className="till-test">Test mode</span>}</p>
      <h1 id="checkout-title" className="num"><span>{formatTokenAmount(total)}</span> <small><TokenLogo currency={payment.currency} size={26}/>{payment.currency}</small></h1>
      {payment.description && <p className="till-for">{payment.description}</p>}
      {payment.checkoutProject && (payment.checkoutProject.domain || payment.checkoutProject.soldBy) && <p className="till-site">
        {payment.checkoutProject.domain && <span title="The owner of this website set up this checkout"><BadgeCheck size={16} aria-hidden/>{payment.checkoutProject.domain}</span>}
        {payment.checkoutProject.soldBy && payment.checkoutProject.soldBy !== displayName && <span>Sold by {payment.checkoutProject.soldBy}</span>}
      </p>}
    </section>
    <section className="slip" data-open={showOrder} aria-label="Order details">
      <button type="button" className="slip-toggle" aria-expanded={showOrder} onClick={() => setShowOrder(open => !open)}>Order details <ChevronDown size={18} aria-hidden/></button>
      <div className="slip-body">
        {details.items.length > 0 && <ul className="slip-items" tabIndex={details.items.length > 4 ? 0 : undefined} aria-label="Items">{details.items.map((item, index) => <li key={index}>
          {(item.imageUrl || item.uploadedImageUrl) && <img src={item.imageUrl || item.uploadedImageUrl} alt="" width="44" height="44" loading="lazy" />}
          <span>{item.name}{item.quantity && item.quantity > 1 ? ` × ${item.quantity}` : ""}</span>
          {item.price != null && Number.isFinite(Number(item.price)) && <b className="num">{money(String(item.price), payment.currency)}</b>}
        </li>)}</ul>}
        {details.items.length === 0 && details.images.length > 0 && <div className="slip-images">{details.images.slice(0, 8).map((url, index) => <img src={url} alt="" key={index} width="56" height="56" loading="lazy" />)}</div>}
        <dl className="num">
          {merchantFeeAmount && Number(merchantFeeAmount) > 0 && <>
            <div><dt>Subtotal</dt><dd>{money(payment.amount, payment.currency)}</dd></div>
            <div><dt>Surcharge</dt><dd>{money(merchantFeeAmount, payment.currency)}</dd></div>
          </>}
          <div><dt>{confirmed ? "Paid" : "You pay"}</dt><dd>{money(total, payment.currency)}</dd></div>
        </dl>
        <ul className="slip-facts" aria-label="About this payment">
          <li><Zap size={16} aria-hidden />Settles in seconds on {payment.chainName || "Arc"}</li>
          <li><Wallet size={16} aria-hidden />Paid straight to {displayName}</li>
          <li><ShieldCheck size={16} aria-hidden />No account or card needed</li>
        </ul>
      </div>
    </section>
  </>;

  return <CheckoutFrame order={order} state={confirmed ? "paid" : "wait"} brand={brand ? {name:displayName,logo:payment.merchantProfile?.logoUrl,color:brand.color}:undefined}>
    <section className="till-panel" aria-label="Payment">
      {confirmed ? <div className="till-done" role="status">
        <span className="till-tick" aria-hidden="true"><Check size={30} strokeWidth={2.25}/></span>
        <h2>{payment.isTest ? "Test payment confirmed" : "Payment confirmed"}</h2><p>{money(total, payment.currency)} paid to {displayName}.</p>
        <Track count={56} wide state="ok" className="till-lit"/>
        <dl>
          <div><dt>Network</dt><dd>{payment.chainName || (payment.isTest ? "Arc Testnet" : "Arc")}</dd></div>
          {payment.txHash && <div><dt>Transaction</dt><dd className="mono">{payment.txHash.slice(0, 10)}…{payment.txHash.slice(-6)}</dd></div>}
        </dl>
        <div className="till-after no-print">
          {receipt && <a className="btn" href={receipt} target="_blank" rel="noreferrer">View transaction <ArrowUpRight size={18} /></a>}
          <button className="btn btn-line" type="button" onClick={() => window.print()}><Printer size={18}/>Print receipt</button>
        </div>
        {!brand && <Link href="/customer" className="text-link no-print">Manage subscriptions <ArrowRight size={16} /></Link>}
      </div> : finishing ? <Notice title="Checking your payment" waiting><p>This link has closed. If your transfer went through in time, it is confirmed here automatically.</p>
        <p>Still waiting after a few minutes? Do not pay again. Send the merchant your transaction from your wallet.</p></Notice>
      : payment.status === "pending" && !wallet.isReady ? <Notice title="Confirming payment" waiting><p>This page updates automatically.</p></Notice>
      : payment.status === "pending" && scan ? <Notice title="Confirming payment" waiting><p>We saw your transfer. This page updates automatically.</p></Notice>
      : <>
      {!unavailable && payment.status==="created" && <PayMethodTabs value={method} onChange={setMethod}/>}
      {scan && !unavailable && payment.status==="created" ? <ScanCheckout id={id} name={displayName} amount={money(total,payment.currency)} network={payment.chainName||"Arc"} offline={paymentQuery.isRefetchError} expiresAt={payment.expiresAt} useWallet={()=>setMethod("wallet")}/>
      : wallet.isReady ? <PaymentActions payment={payment} storageKey={key} unavailable={unavailable} receipt={receipt} refresh={() => void paymentQuery.refetch()} />
      : <Notice title="Wallet unavailable"><p>Reload the checkout to try connecting again, or scan the QR with your phone.</p></Notice>}
      </>}
    </section>
    <footer className="till-foot">
      <a href={`mailto:${brand?.email || details.supportEmail || "support@railor.xyz"}`}>Get payment help</a>
      <a href="/legal/privacy" target="_blank" rel="noopener">Privacy</a>
      <a href="/legal/terms" target="_blank" rel="noopener">Terms</a>
      <a href="/legal/refunds" target="_blank" rel="noopener">Refunds</a>
    </footer>
  </CheckoutFrame>;
}

export default function Checkout() {
  const { id } = useParams<{ id: string }>();
  return id ? <CheckoutContent key={id} id={id} /> : <Information title="Payment link missing" />;
}
