import { useRef, useState } from "react";
import { motion, useMotionValueEvent, useScroll, useTransform } from "framer-motion";
import { Check, Copy, LockKeyhole, QrCode, Wallet } from "lucide-react";
import { checkoutAmounts } from "@shared/checkoutFee";
import { TokenLogo } from "@/components/TokenLogo";
import { Track } from "./Track";
import { useMotionOk } from "./motion";

const sale = checkoutAmounts("250.00");
const money = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/* Scroll positions at which the payment moves on: link shown, checkout open, confirming, paid, received. */
const marks = [.36, .5, .62, .74, .84];

function Phone({ step }: { step: number }) {
  return <div className="flow-phone">
    <div className="flow-screen">
      <div className="flow-due">
        <img src="/brand/railor-pay-light.svg" width="145" height="38" alt=""/>
        <span><i>F</i>Forma Studio<LockKeyhole/></span>
        <strong className="num">{money.format(250)}<TokenLogo currency="USDC" size={24}/><small>USDC</small></strong>
        <em>Design deposit</em>
      </div>
      <div className="flow-way"><span><QrCode/>Scan QR</span><span data-on="true"><Wallet/>Pay with wallet</span></div>
      <div className="flow-net">{[["arc-icon.png", "Arc"], ["chains/solana.svg", "Solana"], ["chains/base.svg", "Base"], ["chains/ethereum.svg", "Ethereum"]].map(([src, name], i) =>
        <span key={name} data-on={i === 0}><img src={"/brand/" + src} alt="" width="22" height="22"/>{name}</span>)}</div>
      <Track count={26} filled={step === 3 ? 15 : 0} state={step > 3 ? "ok" : undefined} wide/>
      <div className="flow-pay" data-paid={step > 3}>{step > 3 ? <><Check/>Paid</> : step === 3 ? "Confirming on Arc" : "Pay 250.00 USDC"}</div>
      <p><span>Paid to</span><span>Forma Studio</span></p>
      <p><span>Network</span><span>Arc</span></p>
    </div>
  </div>;
}

/** A payment, end to end. It starts as a small window inside the heading and opens as you scroll. */
export function LinkToWallet() {
  const box = useRef<HTMLElement>(null);
  const move = useMotionOk();
  const [at, setAt] = useState(0);
  const { scrollYProgress } = useScroll({ target: box, offset: ["start start", "end end"] });
  useMotionValueEvent(scrollYProgress, "change", value => setAt(marks.filter(mark => value >= mark).length));
  const step = move ? at : marks.length;
  const open = useTransform(scrollYProgress, [0, .46], [0, 1]);
  const clip = useTransform(open, value => {
    const rest = 1 - value * value * (3 - 2 * value);
    return `inset(calc(var(--zy) * ${rest}) calc(var(--zx) * ${rest}))`;
  });
  const scale = useTransform(open, [0, 1], [1.2, 1]);
  const drop = useTransform(open, value => `calc(var(--drop) * ${value - 1})`);
  const up = useTransform(open, value => `calc(var(--apart) * ${-(1 - value)})`);
  const down = useTransform(open, value => `calc(var(--apart) * ${1 - value})`);
  const lift = useTransform(open, value => `calc(var(--lift) * ${-value})`);
  const color = useTransform(open, [.5, .8], ["#0a0d14", "#ffffff"]);
  return <section className="zoom" ref={box} data-still={!move}>
    <div className="zoom-pin">
      <motion.div className="zoom-art" style={move ? { clipPath: clip } : undefined}>
        <motion.img src="/brand/scene/horizon.webp" alt="" loading="lazy" width="1920" height="1200" style={move ? { scale } : undefined}/>
      </motion.div>
      <motion.h2 style={move ? { color, y: lift } : undefined}><motion.span style={move ? { y: up } : undefined}>From your link</motion.span><motion.span style={move ? { y: down } : undefined}>to your wallet.</motion.span></motion.h2>
      <motion.div className="zoom-art zoom-front" style={move ? { clipPath: clip } : undefined}>
        <motion.div className="flow" aria-hidden="true" data-step={step} style={move ? { y: drop } : undefined}>
          <div className="flow-end flow-link" data-on={step > 0}>
            <small>You share a link</small><b>Design deposit</b>
            <span>pay.railor.xyz/pay/…<Copy/></span>
          </div>
          <Track className="flow-line" count={18} filled={step > 1 ? 18 : 0} wide/>
          <Phone step={step}/>
          <Track className="flow-line" count={18} filled={step > 3 ? 18 : 0} wide/>
          <div className="flow-end flow-got" data-on={step > 4}>
            <small><Wallet/>Your wallet</small>
            <b className="num"><TokenLogo currency="USDC" size={30}/>+{money.format(Number(sale.net))}</b>
            <span className="num">{money.format(250)} less {money.format(Number(sale.fee))} fee</span>
          </div>
        </motion.div>
      </motion.div>
    </div>
  </section>;
}
