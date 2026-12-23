/**
 * Labs: demos of ideas that are not built yet.
 * Everything here lives in memory. No payment, settlement, bridge or provider connection is real.
 */

import { useMemo, useState } from "react";
import { ArrowRight, ArrowRightLeft, Check, Play, Plug } from "lucide-react";
import type { Merchant } from "@shared/schema";
import { Track } from "@/components/rail/Track";
import { AmountInput } from "@/components/desk/fields";
import { Blank, Facts, Pane, Status } from "@/components/desk/parts";
import { Button } from "@/components/ui/button";

type DemoStatus = "created" | "upi_pending" | "upi_success" | "settlement_queued" | "settled";
interface DemoPaymentIntent { id: string; inrAmount: number; usdcAmount: string; status: DemoStatus; createdAt: string }
const stages: [DemoStatus, string][] = [["created", "Created"], ["upi_pending", "Bank payment sent"], ["upi_success", "Bank payment received"], ["settlement_queued", "Ready to settle"], ["settled", "Settled in USDC"]];

const MOCK_EXCHANGE_RATE = 89.5;
const DEMO_AMOUNT = 1000;
const BRIDGE_FEE = .05;
const chains = [{ id: "ethereum", name: "Ethereum" }, { id: "base", name: "Base" }, { id: "arc", name: "Arc" }];
const providers = ["PayPal", "Stripe", "Razorpay", "Cashfree", "Instamojo"];

export function MoRDemo({ merchant }: { merchant?: Merchant }) {
  // A merchant with a wallet starts verified. Others walk through the pretend check first.
  const [kyc, setKyc] = useState<"not_started" | "pending" | "verified">(merchant?.walletAddress ? "verified" : "not_started");
  const [payments, setPayments] = useState<DemoPaymentIntent[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);

  const move = (id: string, status: DemoStatus) => setPayments(all => all.map(payment => payment.id === id ? { ...payment, status } : payment));
  const simulate = () => {
    if (kyc !== "verified") return;
    setIsProcessing(true);
    const id = `demo_${Date.now()}`;
    setPayments(all => [{ id, inrAmount: DEMO_AMOUNT, usdcAmount: (DEMO_AMOUNT / MOCK_EXCHANGE_RATE).toFixed(2), status: "created", createdAt: new Date().toISOString() }, ...all]);
    setTimeout(() => move(id, "upi_pending"), 500);
    setTimeout(() => move(id, "upi_success"), 1000);
    setTimeout(() => { move(id, "settlement_queued"); setIsProcessing(false); }, 1500);
  };

  return <>
    <Pane title="Bank payment in, USDC out" note={`A customer pays ${DEMO_AMOUNT.toLocaleString("en-US")} INR by UPI. You settle about ${(DEMO_AMOUNT / MOCK_EXCHANGE_RATE).toFixed(2)} USDC, at a sample rate of ${MOCK_EXCHANGE_RATE}.`} flush
      action={kyc === "verified" ? <Button onClick={simulate} disabled={isProcessing}><Play/>{isProcessing ? "Paying…" : "Run a demo payment"}</Button>
        : kyc === "pending" ? <Button onClick={() => setKyc("verified")}><Check/>Pass the demo check</Button>
        : <Button onClick={() => setKyc("pending")}>Start demo setup</Button>}>
      {!payments.length ? <Blank icon={Play} title="No demo payments yet">Run one and watch it move from the bank to USDC.</Blank> : <div className="rows">{payments.map(payment => {
        const at = stages.findIndex(([status]) => status === payment.status);
        return <div key={payment.id} className="row demo-pay">
          <div><b>{payment.inrAmount.toLocaleString("en-US")} INR <ArrowRight className="inline w-4 text-[var(--text-3)]"/> {payment.usdcAmount} USDC</b><p>{new Date(payment.createdAt).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}</p></div>
          <Track count={stages.length} filled={at + 1} run={at < 3}/>
          <Status value={payment.status} label={stages[at][1]} tone={payment.status === "settled" ? "ok" : payment.status === "settlement_queued" ? "open" : "wait"}/>
          {payment.status === "settlement_queued" && <Button size="sm" variant="outline" onClick={() => move(payment.id, "settled")}>Settle it</Button>}
        </div>;
      })}</div>}
    </Pane>
    <div className="pane-pair" data-even="true"><SwapDemo/><BridgeDemo/></div>
    <ProviderDemo/>
  </>;
}

function SwapDemo() {
  const [toUsdc, setToUsdc] = useState(true);
  const [input, setInput] = useState("");
  const amount = parseFloat(input);
  const result = !(amount > 0) ? null : toUsdc ? `${(amount / MOCK_EXCHANGE_RATE).toFixed(2)} USDC` : `${(amount * MOCK_EXCHANGE_RATE).toFixed(2)} INR`;
  return <Pane title="Swap INR and USDC" note="Sample rate, not a quote.">
    <div className="form">
      <div className="tiles" role="group" aria-label="Direction">
        <button type="button" aria-pressed={toUsdc} onClick={() => { setToUsdc(true); setInput(""); }}><b>INR to USDC</b></button>
        <button type="button" aria-pressed={!toUsdc} onClick={() => { setToUsdc(false); setInput(""); }}><b>USDC to INR</b></button>
      </div>
      <label className="grid gap-2 text-[.9375rem] font-medium">You swap<AmountInput currency={toUsdc ? "INR" : "USDC"} value={input} onChange={event => setInput(event.target.value)}/></label>
      <Facts items={[{ label: "Rate", value: `1 USDC = ${MOCK_EXCHANGE_RATE.toFixed(2)} INR` }, { label: "You would get", value: result ?? "—" }]}/>
    </div>
  </Pane>;
}

function BridgeDemo() {
  const [from, setFrom] = useState("ethereum");
  const [to, setTo] = useState("base");
  const [input, setInput] = useState("");
  const amount = parseFloat(input);
  const quote = useMemo(() => amount > 0 ? { fee: amount * BRIDGE_FEE / 100, output: amount * (1 - BRIDGE_FEE / 100) } : null, [amount]);
  const pickFrom = (id: string) => { setFrom(id); if (to === id) setTo(chains.find(chain => chain.id !== id)!.id); };
  return <Pane title="Move USDC between networks" note={`Sample fee of ${BRIDGE_FEE}%.`} action={<a className="pane-link" href="/dashboard/bridge">Real bridge<ArrowRightLeft/></a>}>
    <div className="form">
      {([["From", from, pickFrom, chains], ["To", to, setTo, chains.filter(chain => chain.id !== from)]] as const).map(([label, value, pick, options]) =>
        <div key={label} className="chips" role="group" aria-label={label}><span className="w-12 self-center text-[var(--text-2)]">{label}</span>{options.map(chain => <button type="button" key={chain.id} aria-pressed={value === chain.id} onClick={() => pick(chain.id)}>{chain.name}</button>)}</div>)}
      <label className="grid gap-2 text-[.9375rem] font-medium">You move<AmountInput currency="USDC" value={input} onChange={event => setInput(event.target.value)}/></label>
      <Facts items={[{ label: "Fee", value: quote ? `${quote.fee.toFixed(4)} USDC` : "—" }, { label: "Would arrive", value: quote ? `${quote.output.toFixed(4)} USDC` : "—" }]}/>
    </div>
  </Pane>;
}

function ProviderDemo() {
  const [connected, setConnected] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const toggle = async (name: string) => {
    if (connected.includes(name)) return setConnected(all => all.filter(item => item !== name));
    setBusy(name);
    await new Promise(resolve => setTimeout(resolve, 1500));
    setConnected(all => [...all, name]);
    setBusy(null);
  };
  return <Pane title="Take payments from other providers" note="Shows how a connected provider could settle to you in USDC. The buttons do not contact anyone." flush>
    <div className="rows">{providers.map(name => {
      const on = connected.includes(name);
      return <div key={name} className="row">
        <div className="flex items-center gap-3"><span className="initial" aria-hidden="true">{name[0]}</span><b>{name}</b></div>
        {on && <Status value="connected" label="Demo connected" tone="open"/>}
        <Button size="sm" variant="outline" onClick={() => void toggle(name)} disabled={busy !== null}><Plug/>{busy === name ? "Connecting…" : on ? "Disconnect" : "Try connecting"}</Button>
      </div>;
    })}</div>
  </Pane>;
}
