import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { useLocation, useParams } from "wouter";
import { formatTokenAmount, shortAddress } from "@/lib/payment-display";
import { CheckoutFrame, Payee } from "@/components/CheckoutFrame";
import { TokenLogo } from "@/components/TokenLogo";
import { Track } from "@/components/rail/Track";

const currencies = ["USDC", "EURC"];
const amountPattern = /^\d{1,12}(?:\.\d{1,6})?$/;

export default function QRPayment() {
  const { merchantId = "" } = useParams<{ merchantId: string }>();
  const [, navigate] = useLocation();
  const [params] = useState(() => new URLSearchParams(window.location.search));
  const [amount, setAmount] = useState(params.get("amount") ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const qrCodeId = params.get("id") || params.get("qrCodeId") || undefined;
  const fixedAmount = params.has("amount");
  const requestedCurrency = params.get("currency") || "USDC";
  const currency = currencies.includes(requestedCurrency) ? requestedCurrency : "USDC";
  const validWallet = /^0x[0-9a-f]{40}$/i.test(merchantId);
  const { data: merchant, isLoading } = useQuery<{ business_name?: string }>({
    queryKey: ["/api/merchant/public", merchantId + (qrCodeId ? "?qr=" + encodeURIComponent(qrCodeId) : "")],
    enabled: validWallet,
    retry: false,
  });

  async function openCheckout(event: FormEvent) {
    event.preventDefault();
    if (busy || !validWallet) return;
    const value = amount.trim();
    if (!amountPattern.test(value) || Number(value) <= 0) {
      setError("Enter an amount greater than zero, with up to six decimal places.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/qr/${encodeURIComponent(merchantId)}/checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ amount: value, currency, qrCodeId }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.id) throw new Error(result?.error || "Could not open checkout. Please try again.");
      navigate(`/checkout/${encodeURIComponent(result.id)}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not open checkout.");
    } finally {
      setBusy(false);
    }
  }

  const name = merchant?.business_name || (isLoading ? "Finding recipient" : shortAddress(merchantId));
  return <CheckoutFrame order={validWallet ? <section className="till-order">
    <Payee name={name}/>
    {fixedAmount && amountPattern.test(amount) && <><p className="till-label">Total due</p>
      <p className="till-big num"><span>{formatTokenAmount(amount)}</span> <small><TokenLogo currency={currency} size={26}/>{currency}</small></p></>}
  </section> : undefined}>
    <div className="till-note">
      <p className="till-kicker">QR payment</p>
      <h1>{validWallet ? <>Pay {name}</> : "Invalid payment link"}</h1>
      {validWallet ? <form onSubmit={openCheckout}>
        <label className="till-money"><span>Amount in {currency}</span><input inputMode="decimal" placeholder="0.00" value={amount} onChange={event => setAmount(event.target.value)} readOnly={fixedAmount} required aria-invalid={!!error} /><em><TokenLogo currency={currency} size={24}/>{currency}</em></label>
        {error && <p className="till-alert" role="alert">{error}</p>}
        <button type="submit" className="btn" disabled={busy} data-busy={busy}>
          {busy ? <><Track count={9} run/>Opening checkout</> : <>Continue to checkout <ArrowRight size={18} /></>}
        </button>
      </form> : <p>Ask the merchant for a new QR code.</p>}
    </div>
  </CheckoutFrame>;
}
