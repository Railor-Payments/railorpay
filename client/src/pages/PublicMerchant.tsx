import { useEffect, useState } from "react";
import { useParams, Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BadgeCheck, Check, Copy, Loader2, Wallet } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { formatTokenAmount, shortAddress } from "@/lib/payment-display";
import "./checkout.css";

interface PublicMerchantData {
  wallet: string;
  business_name: string;
  logo_url: string | null;
  verified: boolean;
  stats: { total_transactions: number };
  payment_links: Array<{ id: string; title: string; amount: string; currency: string; url: string }>;
}

export default function PublicMerchant() {
  const { wallet = "" } = useParams<{ wallet: string }>();
  const [copyStatus, setCopyStatus] = useState("");
  const { data: merchant, isLoading } = useQuery<PublicMerchantData>({
    queryKey: ["/api/merchant/public", wallet],
    enabled: /^0x[0-9a-f]{40}$/i.test(wallet),
    retry: false,
  });
  const displayName = merchant?.business_name || shortAddress(merchant?.wallet);
  useEffect(() => {
    if (!displayName) return;
    const originalTitle = document.title;
    document.title = displayName + " · Railor Pay";
    return () => { document.title = originalTitle; };
  }, [displayName]);

  async function copyAddress() {
    if (!merchant) return;
    try {
      await navigator.clipboard.writeText(merchant.wallet);
      setCopyStatus("Address copied");
    } catch {
      setCopyStatus(merchant.wallet);
    }
  }

  return <div className="pay-site">
    <Navbar />
    <main className="merchant-public">
      {isLoading ? <div className="merchant-card"><Loader2 className="animate-spin" aria-hidden /><h1>Finding merchant</h1></div>
        : !merchant ? <div className="merchant-card"><h1>Merchant unavailable</h1><p>Ask the merchant for an updated link.</p><Link href="/">Railor Pay <ArrowRight size={16} /></Link></div>
        : <>
          <header className="merchant-card">
            <div className="merchant-heading">
              {merchant.logo_url ? <img alt="" src={merchant.logo_url} height="64" width="64" />
                : <span className="merchant-initial" aria-hidden>{displayName.slice(0, 1).toUpperCase()}</span>}
              <div><h1>{displayName}</h1>{merchant.verified && <p><BadgeCheck size={15} /> Verified merchant</p>}</div>
            </div>
            <div className="merchant-wallet"><button type="button" onClick={() => void copyAddress()} aria-label="Copy merchant wallet address"><Wallet size={16} /> {shortAddress(merchant.wallet)} {copyStatus === "Address copied" ? <Check size={13} /> : <Copy size={13} />}</button>
              {copyStatus && <span role="status">{copyStatus}</span>}</div>
          </header>
          <section aria-labelledby="merchant-links" className="merchant-options">
            <div className="merchant-options-head"><h2 id="merchant-links">Payment links</h2>{merchant.stats.total_transactions > 0 && <span>{merchant.stats.total_transactions.toLocaleString("en-US")} confirmed</span>}</div>
            {merchant.payment_links.length ? <ul>{merchant.payment_links.map(payment => <li key={payment.id}>
              <Link href={payment.url}><span>{payment.title}</span><span>{formatTokenAmount(payment.amount)} {payment.currency}<ArrowRight size={17} /></span></Link>
            </li>)}</ul> : <p className="merchant-card">No open payment links.</p>}
          </section>
        </>}
    </main>
    <Footer />
  </div>;
}
