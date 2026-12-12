import { TokenLogo } from "@/components/TokenLogo";
import { PayContact } from "@/components/PayContact";
import { useState, useRef, useEffect } from "react";
import { Link } from "wouter";
import { ArrowRight, ArrowUpRight, Pause, Play } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { FeeComparison } from "@/components/FeeComparison";
import { DashboardPreview } from "@/components/DashboardPreview";
import { DemoGallery, HowItWorks } from "@/components/DemoGallery";
import { IntegrationCode } from "@/components/IntegrationCode";
import { Benefits } from "@/components/Benefits";
import { HeroPreview } from "@/components/HeroPreview";
import CheckoutFilm from "@/components/CheckoutFilm";



export default function Landing() {

  const film = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [poster, setPoster] = useState(() =>
    typeof window !== "undefined" && window.matchMedia("(max-width: 680px)").matches
      ? "/brand/pay-flow-m.jpg" : "/brand/pay-flow.jpg"
  );
  useEffect(() => {
    const small = matchMedia("(max-width: 680px)");
    const updatePoster = () => setPoster(small.matches ? "/brand/pay-flow-m.jpg" : "/brand/pay-flow.jpg");
    small.addEventListener("change", updatePoster);
    return () => small.removeEventListener("change", updatePoster);
  }, []);
  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      if (motion.matches) film.current?.pause();
      else void film.current?.play().catch(() => {});
    };
    sync();
    motion.addEventListener("change", sync);
    return () => motion.removeEventListener("change", sync);
  }, []);

  return (
    <div className="pay-site">
      <a href="#content" className="sr-only focus:not-sr-only">Skip to content</a><Navbar />
      <main id="content">
        <section className="rp-cinema">
          <video ref={film} loop muted playsInline preload="none" poster={poster} aria-hidden="true" onPlay={()=>setPlaying(true)} onPause={()=>setPlaying(false)}>
            <source src="/brand/pay-flow-m.mp4" media="(max-width: 680px)" type="video/mp4"/>
            <source src="/brand/pay-flow.mp4" type="video/mp4"/>
          </video>
          <button
            type="button"
            className="rp-play"
            aria-label={playing ? "Pause hero animation" : "Play hero animation"}
            onClick={() => playing ? film.current?.pause() : void film.current?.play().catch(() => {})}
          >
            {playing ? <Pause size={15} aria-hidden fill="currentColor" /> : <Play size={15} aria-hidden fill="currentColor" />}
          </button>
          <div className="pay-hero pay-width">
          <div className="pay-hero-grid">
            <div className="pay-intro">
              <p className="pay-label arc-lockup">Powered by <img src="/brand/arc.svg" alt="Arc" width="76" height="26" /></p>
              <h1>Get paid in<br/><em>stablecoins.</em></h1>
              <p className="pay-lede">Collect USDC and EURC with a link, an invoice or a few lines of code. Payments go straight to your wallet.</p>
              <div className="pay-actions">
                <Link className="pay-primary" href="/login">Get started <ArrowUpRight size={18} /></Link>
                <a href="#transfers" className="pay-secondary">Try checkout <ArrowRight size={16} /></a>
              </div>
            </div>
            <HeroPreview playing={playing} />
          </div></div>
        </section>
        <div className="rp-facts pay-width"><span><b>0.5%</b> processing fee</span><span><TokenLogo currency="USDC" size={27}/><b>USDC</b> + <TokenLogo currency="EURC" size={27}/><b>EURC</b> on Arc</span><span><img src="/brand/circle.svg" alt="" width="27" height="27"/><b>Circle CCTP</b> for USDC transfers</span></div>
        <HowItWorks />
        <FeeComparison />
        <DemoGallery />
        <section className="pay-transfer pay-width" id="transfers">
          <div className="pay-transfer-heading">
            <p className="pay-label">Payment playground</p>
            <h2>Try the checkout.</h2>
            <p>Choose an order, set a price and follow a simulated payment through to the receipt.</p>
          </div>
          <CheckoutFilm />
        </section>



        <section id="integration" className="pay-integration-section pay-width">
          <div>
            <p className="pay-label">For developers</p>
            <h2>Checkout in three lines.</h2>
            <p>Link a receiving wallet and set <code>RAILOR_PAY_SECRET_KEY</code> on your server. Start with a test key. One call creates a USDC checkout and returns a link to share.</p>
          </div>
          <IntegrationCode />
        </section>

        <section className="pay-width rp-labeling" id="white-label">
          <div><p className="pay-label">White-label checkout</p><h2>Your brand, through to the receipt.</h2>
            <p>Use your business name, logo, button color and support email on hosted checkout. Preview the page in Settings before sharing a payment link.</p>
            <Link className="pay-primary" href="/dashboard/settings#checkout-brand">Customize checkout <ArrowUpRight size={17}/></Link>
          </div>
          <div className="rp-brand-example"><strong>Forma Studio</strong><small>Example checkout</small><span><TokenLogo currency="EURC" size={30}/> 120.00 EURC</span><b>Pay 120.00 EURC</b></div>
        </section>
        <DashboardPreview />
        <Benefits />


        <section className="pay-width rp-agents"><p className="pay-label">Coming soon</p><h2>Agentic payments</h2><p>Give an AI agent a spending limit and decide which purchases need your approval.</p><a href="#contact">Ask about early access ↗</a></section>
        <PayContact />
      </main>
      <Footer />
    </div>
  );
}