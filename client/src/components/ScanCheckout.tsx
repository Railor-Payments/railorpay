import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Check, Copy, QrCode, Wallet } from "lucide-react";
import { Track } from "@/components/rail/Track";

export type PayMethod = "scan" | "wallet";

// Phones can't scan their own screen, so they start on the wallet tab.
export function defaultPayMethod(): PayMethod {
  if (typeof window === "undefined" || !window.matchMedia) return "wallet";
  return window.matchMedia("(pointer: fine) and (min-width: 820px)").matches ? "scan" : "wallet";
}

export function PayMethodTabs({ value, onChange }: { value: PayMethod; onChange: (next: PayMethod) => void }) {
  return <div className="segs till-tabs" role="tablist" aria-label="Payment method">
    <button type="button" role="tab" aria-selected={value === "scan"} onClick={() => onChange("scan")}><QrCode size={17}/>Scan QR</button>
    <button type="button" role="tab" aria-selected={value === "wallet"} onClick={() => onChange("wallet")}><Wallet size={17}/>Pay with wallet</button>
  </div>;
}

function useCountdown(expiresAt?: string | Date | null) {
  const end = expiresAt ? Date.parse(String(expiresAt)) : NaN;
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!Number.isFinite(end)) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [end]);
  if (!Number.isFinite(end)) return null;
  const left = Math.max(0, Math.floor((end - now) / 1000));
  if (left > 24 * 3600) return null;
  const h = Math.floor(left / 3600), m = Math.floor(left % 3600 / 60), s = left % 60;
  return (h ? h + ":" + String(m).padStart(2, "0") : String(m)) + ":" + String(s).padStart(2, "0");
}

export function ScanCheckout({ id, amount, name, network, offline, expiresAt, useWallet }: {
  id: string; amount: string; name: string; network: string; offline: boolean; expiresAt?: string | Date | null; useWallet: () => void;
}) {
  const [message, setMessage] = useState("");
  const url = new URL("/checkout/" + encodeURIComponent(id), location.origin).href;
  const local = ["127.0.0.1", "localhost", "[::1]"].includes(location.hostname);
  const left = useCountdown(expiresAt);
  const copied = message === "Checkout link copied.";
  async function copy() {
    try { await navigator.clipboard.writeText(url); setMessage("Checkout link copied."); }
    catch { setMessage(url); }
  }
  return <section className="scan" aria-label="Scan to pay">
    <div className="scan-code"><QRCodeSVG value={url} size={232} level="M" marginSize={0} fgColor="#0a0d14" bgColor="#ffffff" title={"Scan to pay " + name}/><i aria-hidden/></div>
    <p className="scan-sum"><b className="num">{amount}</b><span>to {name} · {network}</span></p>
    <div className="scan-wait">
      <Track count={40} run wide/>
      <p role="status">{offline ? "Reconnecting to payment status…" : local ? "Local preview: this QR only works on this computer." : "Waiting for payment. This page updates by itself."}</p>
      {left && <p className="scan-left">QR expires in <b className="num">{left}</b></p>}
    </div>
    <ol className="scan-steps">
      <li>Open your phone camera or wallet app and scan.</li>
      <li>Check the amount and approve in your wallet.</li>
    </ol>
    <div className="scan-links">
      <button type="button" onClick={copy}>{copied ? <Check size={16}/> : <Copy size={16}/>}Copy link</button>
      <button type="button" onClick={useWallet}><Wallet size={16}/>Pay on this device</button>
    </div>
    <small role="status">{message}</small>
  </section>;
}
