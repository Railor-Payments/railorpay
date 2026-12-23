import { useEffect, useState } from "react";
import { useParams, Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BadgeCheck, Check, Copy } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { formatTokenAmount, shortAddress } from "@/lib/payment-display";
import { TokenLogo } from "@/components/TokenLogo";
import { Track } from "@/components/rail/Track";
import "@/styles/site.css";
import "@/styles/pages.css";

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

  return <div className="site">
    <Navbar />
    <main className="page">
      <header className="open shop">
        <div className="open-text">
          {isLoading ? <div role="status"><Track count={12} run/><h1>Finding merchant</h1></div>
            : !merchant ? <><h1>Merchant unavailable</h1><p>Ask the merchant for an updated link.</p><Link href="/" className="btn">Railor Pay <ArrowRight size={18} /></Link></>
            : <>
              {merchant.logo_url ? <img className="shop-mark" alt="" src={merchant.logo_url} height="72" width="72" />
                : <span className="shop-mark" aria-hidden="true">{displayName.slice(0, 1).toUpperCase()}</span>}
              <h1>{displayName}</h1>
              <div className="open-meta">
                {merchant.verified && <span className="shop-ok"><BadgeCheck size={18} aria-hidden/> Verified merchant</span>}
                {merchant.stats.total_transactions > 0 && <span className="num">{merchant.stats.total_transactions.toLocaleString("en-US")} confirmed</span>}
                <button type="button" onClick={() => void copyAddress()} aria-label="Copy merchant wallet address"><span className="mono">{shortAddress(merchant.wallet)}</span>{copyStatus === "Address copied" ? <Check size={16} /> : <Copy size={16} />}</button>
                {copyStatus && <span role="status">{copyStatus}</span>}
              </div>
            </>}
        </div>
        <div className="open-art"><img src="/brand/scene/slab.webp" alt=""/></div>
      </header>
      {merchant && <section className="wrap shop-links" aria-labelledby="merchant-links">
        <h2 id="merchant-links">Payment links</h2>
        {merchant.payment_links.length ? <ul>{merchant.payment_links.map(payment => <li key={payment.id}>
          <Link href={payment.url}><span>{payment.title}</span><b className="num">{formatTokenAmount(payment.amount)}</b><em><TokenLogo currency={payment.currency} size={22}/>{payment.currency}</em><ArrowRight size={20} aria-hidden/></Link>
        </li>)}</ul> : <p>No open payment links.</p>}
      </section>}
    </main>
    <Footer />
  </div>;
}
