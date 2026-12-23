import { useRef } from "react";
import { ArrowRight } from "lucide-react";
import { motion, useScroll, useTransform } from "framer-motion";
import { TokenLogo } from "@/components/TokenLogo";
import { PayContact } from "@/components/PayContact";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { FeeComparison } from "@/components/FeeComparison";
import { DashboardPreview } from "@/components/DashboardPreview";
import { DemoGallery, HowItWorks } from "@/components/DemoGallery";
import { IntegrationCode } from "@/components/IntegrationCode";
import { Benefits } from "@/components/Benefits";
import { HeroStage } from "@/components/HeroStage";
import { WhiteLabel } from "@/components/WhiteLabel";
import { Film } from "@/components/rail/Film";
import { useMotionOk, useReveal } from "@/components/rail/motion";
import CheckoutFilm from "@/components/CheckoutFilm";
import "@/styles/site.css";
import "@/styles/landing.css";

function Hero() {
  const hero = useRef<HTMLElement>(null);
  const move = useMotionOk();
  const { scrollYProgress } = useScroll({ target: hero, offset: ["start start", "end start"] });
  const art = useTransform(scrollYProgress, [0, 1], ["0%", "24%"]);
  const text = useTransform(scrollYProgress, [0, .5], [0, -70]);
  const fade = useTransform(scrollYProgress, [0, .38], [1, 0]);
  return <section className="hero" ref={hero}>
    <motion.div className="hero-art" style={{ y: move ? art : 0 }}><Film/></motion.div>
    <motion.div className="hero-text wrap" style={{ y: move ? text : 0, opacity: move ? fade : 1 }}>
      <h1><span>Get paid in </span><span>stablecoins.</span></h1>
      <p>Collect USDC and EURC with a link, an invoice or a few lines of code. Payments go straight to your wallet.</p>
      <div className="hero-go"><a className="btn btn-white" href="/login">Get started <ArrowRight size={18}/></a><a href="#transfers" className="btn btn-glass">Try checkout</a></div>
      <small className="hero-arc">Powered by <img src="/brand/arc.svg" alt="Arc" width="58" height="20"/></small>
    </motion.div>
    <div className="wrap hero-stage"><HeroStage/></div>
  </section>;
}

export default function Landing() {
  const page = useRef<HTMLDivElement>(null);
  useReveal(page);
  return <div className="site" ref={page}>
    <a href="#content" className="sr-only focus:not-sr-only skip">Skip to content</a>
    <Navbar over/>
    <main id="content">
      <Hero/>
      <section className="facts"><div className="wrap">
        <p><b className="num">0.5%</b> processing fee</p>
        <p><span><TokenLogo currency="USDC" size={30}/><TokenLogo currency="EURC" size={30}/></span><b>USDC and EURC</b> on Arc</p>
        <p><span><img src="/brand/circle.svg" alt="" width="30" height="30"/></span><b>Circle CCTP</b> for USDC transfers</p>
      </div></section>
      <HowItWorks/>
      <FeeComparison/>
      <DemoGallery/>
      <section className="band" id="transfers"><div className="wrap">
        <div className="head"><h2 data-reveal-lines><span>Try the checkout.</span></h2><p>Choose an order, set a price and follow a simulated payment through to the receipt.</p></div>
        <CheckoutFilm/>
      </div></section>
      <section id="integration" className="build dark">
        <img src="/brand/scene/switch.webp" alt="" loading="lazy" width="1920" height="1080"/>
        <div className="wrap">
          <div><h2 data-reveal-lines><span>Checkout in</span><span>three lines.</span></h2>
            <p>Link a receiving wallet and set <code>RAILOR_PAY_SECRET_KEY</code> on your server. Start with a test key. One call creates a USDC checkout and returns a link to share.</p>
            <a className="text-link" href="/docs">Read the docs <ArrowRight size={16}/></a></div>
          <IntegrationCode/>
        </div>
      </section>
      <WhiteLabel/>
      <DashboardPreview/>
      <Benefits/>
      <section className="soon"><div className="wrap"><span>Coming soon</span><h2>Agentic payments</h2><p>Give an AI agent a spending limit and decide which purchases need your approval.</p><a className="text-link" href="#contact">Ask about early access <ArrowRight size={16}/></a></div></section>
      <PayContact/>
    </main>
    <Footer/>
  </div>;
}
