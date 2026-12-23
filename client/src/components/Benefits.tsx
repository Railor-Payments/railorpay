import { useRef } from "react";
import { Link } from "wouter";
import { ArrowRight } from "lucide-react";
import { motion, useScroll, useTransform } from "framer-motion";
import { useMotionOk } from "@/components/rail/motion";

const coins = [
  { n: 1, w: 350, h: 363, left: "56%", top: "2%", size: 21, far: -120, turn: 14 },
  { n: 3, w: 339, h: 291, left: "80%", top: "26%", size: 17, far: -260, turn: -22 },
  { n: 5, w: 200, h: 337, left: "73%", top: "-8%", size: 8, far: -60, turn: 30 },
  { n: 4, w: 365, h: 234, left: "62%", top: "58%", size: 15, far: -360, turn: 18 },
  { n: 2, w: 310, h: 341, left: "90%", top: "66%", size: 13, far: -190, turn: -16 },
];

function Coin({ coin, progress, move }: { coin: typeof coins[number]; progress: ReturnType<typeof useScroll>["scrollYProgress"]; move: boolean }) {
  const y = useTransform(progress, [0, 1], [-coin.far * .5, coin.far * .5]);
  const rotate = useTransform(progress, [0, 1], [-coin.turn, coin.turn]);
  return <motion.img src={"/brand/scene/coin-" + coin.n + ".webp"} width={coin.w} height={coin.h} alt="" loading="lazy" style={{ left: coin.left, top: coin.top, width: coin.size + "%", y: move ? y : 0, rotate: move ? rotate : 0 }}/>;
}

export function Benefits() {
  const box = useRef<HTMLElement>(null);
  const move = useMotionOk();
  const { scrollYProgress } = useScroll({ target: box, offset: ["start end", "end start"] });
  return <section className="band why" id="why" ref={box}><div className="wrap">
    <div className="coins" aria-hidden="true">{coins.map(coin => <Coin key={coin.n} coin={coin} progress={scrollYProgress} move={move}/>)}</div>
    <div className="head"><h2 data-reveal-lines><span>One checkout,</span><span>your brand.</span></h2></div>
    <div className="reasons" id="benefits">
      <article data-reveal><h3>0.5% per payment</h3><p>See your proceeds before you charge. The same platform rate applies to links, invoices and API checkouts.</p>
        <Link className="text-link" href="/pricing">See pricing <ArrowRight size={16}/></Link></article>
      <article data-reveal style={{ "--d": 1 } as React.CSSProperties}><h3>Settle to your wallet</h3><p>Receive USDC or EURC on Arc. Customers can also move USDC from Solana, Base or Ethereum through Circle CCTP before they pay.</p>
        <div className="marks">{["arc-icon.png","usdc.svg","eurc.svg","chains/base.svg","chains/solana.svg","chains/ethereum.svg","circle.svg"].map((logo,i)=><img key={logo} width="26" height="26" src={"/brand/"+logo} alt={["Arc","USDC","EURC","Base","Solana","Ethereum","Circle"][i]}/>)}</div></article>
      <article data-reveal style={{ "--d": 2 } as React.CSSProperties}><h3>Keep your identity</h3><p>Use your name, logo and accent color from checkout through the web receipt. Start with a payment link and add an API when you need it.</p>
        <Link className="text-link" href="/dashboard/invoices">Invoice a client <ArrowRight size={16}/></Link>
        <Link className="text-link" href="/dashboard/payment-links">Share a checkout <ArrowRight size={16}/></Link></article>
    </div>
  </div></section>;
}
