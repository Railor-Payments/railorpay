import { useRef } from "react";
import { ArrowRight, ArrowUpRight, Check, ScanLine, Wallet } from "lucide-react";
import { motion, useScroll, useTransform } from "framer-motion";
import { QRCodeSVG } from "qrcode.react";
import { PaymentArt, examples } from "./PaymentArt";
import { TokenLogo } from "./TokenLogo";
import { LinkToWallet } from "./rail/LinkToWallet";
import { useMotionOk } from "./rail/motion";
import { Track } from "./rail/Track";

const steps = [
  { title: "Set up your gateway", copy: "Choose your settlement wallet and add Railor Pay to your site with the SDK or a payment link.", art: "switch" },
  { title: "Customers pay", copy: "They open checkout, scan a QR code or connect a wallet, then approve the payment.", art: "slab" },
  { title: "Get paid in your wallet", copy: "Receive USDC on Arc, Base or Solana, or EURC on Arc. Timing depends on the network.", art: "stack" },
] as const;

function Overlay({ step }: { step: number }) {
  if (step === 0) return <div className="lay lay-set">
    <span><Wallet size={17}/>Settlement wallet<Check size={16}/></span>
    <p className="mono">0x4c1…9f20</p>
    <div>{[["arc-icon.png", "Arc"], ["chains/base.svg", "Base"], ["chains/solana.svg", "Solana"]].map(([src, name], i) =>
      <em key={name} data-on={i === 0}><img src={"/brand/" + src} alt="" width="18" height="18"/>{name}</em>)}</div>
  </div>;
  if (step === 1) return <>
    <div className="lay-qr"><QRCodeSVG value="https://pay.railor.xyz/#transfers" size={200} fgColor="#0b1a33" bgColor="transparent"/><i/></div>
    <div className="lay lay-scan"><ScanLine size={17}/>Scan to try checkout</div>
  </>;
  return <div className="lay lay-got"><TokenLogo currency="USDC" size={36}/><span>Settled on Arc<b className="num">+99.50 USDC</b><small className="num">Platform fee 0.50 USDC</small></span><Track count={18} state="ok"/></div>;
}

function Step({ i, count }: { i: number; count: number }) {
  const step = steps[i];
  const card = useRef<HTMLElement>(null);
  const move = useMotionOk();
  const { scrollYProgress } = useScroll({ target: card, offset: ["start end", "end start"] });
  const drift = useTransform(scrollYProgress, [0, 1], ["-7%", "7%"]);
  const scale = useTransform(scrollYProgress, [.5, 1], [1, i === count - 1 ? 1 : .95]);
  return <motion.article ref={card} className="step" style={{ "--i": i, scale: move ? scale : 1 } as never}>
    <div className="step-text"><span className="num" aria-hidden="true">{i + 1}</span><h3>{step.title}</h3><p>{step.copy}</p></div>
    <div className={"step-art step-" + step.art} aria-hidden="true">
      <motion.div style={{ y: move ? drift : 0 }}><img src={"/brand/scene/" + step.art + ".webp"} loading="lazy" width="1280" height={step.art === "switch" ? 720 : 1280} alt=""/>{i === 1 && <Overlay step={i}/>}</motion.div>
      {i !== 1 && <Overlay step={i}/>}
    </div>
  </motion.article>;
}

export function HowItWorks() {
  return <div id="videos">
    <LinkToWallet/>
    <section className="band" aria-label="How Railor Pay works"><div className="wrap">
      <div className="steps">{steps.map((step, i) => <Step key={step.title} i={i} count={steps.length}/>)}</div>
      <a className="text-link steps-try" href="#transfers">Try a sample payment <ArrowRight size={17}/></a>
    </div></section>
  </div>;
}

const order = ["checkout", "link", "qr", "invoice", "api", "events"] as const;

export function DemoGallery() {
  return <section className="band" id="product"><div className="wrap">
    <div className="head"><h2 data-reveal-lines><span>At the counter, in a chat</span><span>or inside your app.</span></h2></div>
    <div className="tiles">{order.map((kind, i) => {
      const item = examples.find(example => example.kind === kind)!;
      return <a key={kind} href={item.href} className={"tile tile-" + kind}>
        <div data-reveal style={{ "--d": i % 3 } as React.CSSProperties}><h3>{item.title}<ArrowUpRight size={20}/></h3><p>{item.copy}</p></div>
        <div className="tile-art" data-reveal style={{ "--d": i % 3 + 1 } as React.CSSProperties}><PaymentArt kind={kind}/></div>
      </a>;
    })}</div>
  </div></section>;
}
