import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowRight, Check, Copy, FileText, Link2, LockKeyhole, QrCode, Terminal, Wallet } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { TokenLogo } from "@/components/TokenLogo";
import { Track } from "@/components/rail/Track";
import { useInView, useMotionOk, useScene } from "@/components/rail/motion";
import { checkoutAmounts } from "@shared/checkoutFee";

const show = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const marks = [0, 1000, 2000, 2900, 4300, 5500, 6900];
const length = 9400;

/* Steps: 0 empty, 1 filled, 2 created, 3 customer sees it, 4 opens checkout, 5 confirming, 6 paid */
const scenes = [
  { id: "link", tab: "Payment link", icon: Link2, amount: "250.00", currency: "USDC", item: "Design deposit", cursor: [[78, 86], [24, 45], [16, 79], [72, 34], [76, 80], [76, 80], [88, 92]] },
  { id: "qr", tab: "QR code", icon: QrCode, amount: "18.50", currency: "EURC", item: "Table 4", cursor: [[80, 84], [22, 45], [16, 79], [70, 40], [76, 80], [76, 80], [88, 92]] },
  { id: "invoice", tab: "Invoice", icon: FileText, amount: "1480.00", currency: "USDC", item: "Invoice 1048", cursor: [[80, 80], [26, 40], [16, 79], [72, 44], [76, 80], [76, 80], [88, 92]] },
  { id: "api", tab: "API", icon: Terminal, amount: "29.00", currency: "USDC", item: "Pro plan", cursor: [[80, 80], [30, 50], [30, 62], [72, 52], [76, 80], [76, 80], [88, 92]] },
].map(scene => ({ ...scene, ...checkoutAmounts(scene.amount) }));
type Scene = typeof scenes[number];

const total = (scene: Scene) => show.format(Number(scene.amount));

function Merchant({ scene, step }: { scene: Scene; step: number }) {
  if (scene.id === "api") return <div className="st-code">
    {["import { checkout } from \"railorpay\";", "", "const url = await checkout(\"29.00\");", "", step > 1 ? "→ https://pay.railor.xyz/checkout/…" : ""].map((line, i) =>
      <code key={i} data-on={step > 0 || i === 0} data-out={i === 4} style={{ "--i": i } as CSSProperties}>{line || " "}</code>)}
    <div className="st-event" data-on={step > 5}><Check size={15}/>payment.succeeded <span>signature valid</span></div>
  </div>;
  return <div className="st-form">
    {scene.id === "invoice" ? <div className="st-lines">
      {[["Design, 3 days", 1080], ["Illustration", 400]].map(([name, price], i) =>
        <p key={name} data-on={step > 0} style={{ "--i": i } as CSSProperties}><span>{name}</span><b className="num">{show.format(Number(price))}</b></p>)}
    </div> : <div className="st-box"><small>For</small><span data-on={step > 0}>{scene.item}</span></div>}
    <div className="st-box"><small>{scene.id === "invoice" ? "Total" : "Amount"}</small><span data-on={step > 0} className="num">{total(scene)}</span><em><TokenLogo currency={scene.currency} size={20}/>{scene.currency}</em></div>
    <div className="st-make">
      <span className="st-btn" data-press={step === 2}>{scene.id === "qr" ? "Show QR code" : scene.id === "invoice" ? "Send invoice" : "Create link"}</span>
      <span className="st-made" data-on={step > 1}>{scene.id === "qr" ? <><QrCode size={15}/>Ready to scan</> : scene.id === "invoice" ? <><Check size={15}/>Sent by email</> : <><Copy size={14}/>pay.railor.xyz/pay/…</>}</span>
    </div>
  </div>;
}

function Arrival({ scene }: { scene: Scene }) {
  if (scene.id === "qr") return <div className="st-scan"><QRCodeSVG value="https://pay.railor.xyz/#transfers" size={148} fgColor="#0a0d14" bgColor="transparent"/><i/></div>;
  if (scene.id === "api") return <div className="st-app"><LockKeyhole size={20}/><b>Pro plan</b><span className="num">29.00 USDC a month</span><em>Upgrade <ArrowRight size={15}/></em></div>;
  if (scene.id === "invoice") return <div className="st-mail"><small>Forma Studio</small><b>Invoice 1048</b><span className="num">{total(scene)} USDC due</span><em>View and pay <ArrowRight size={15}/></em></div>;
  return <div className="st-chat"><p>Here’s the link for the deposit.</p><p className="st-url"><img src="/brand/railor-pay-mark.svg" alt="" width="26" height="26"/><span><b>Design deposit</b>pay.railor.xyz</span></p></div>;
}

function Customer({ scene, step }: { scene: Scene; step: number }) {
  return <div className="st-phone">
    <div className="st-arrival" data-on={step === 3}><Arrival scene={scene}/></div>
    <div className="st-pay" data-on={step > 3} data-paid={step > 5}>
      <div className="st-pay-top"><b>{scene.id === "api" ? "Your app" : "Forma Studio"}</b><LockKeyhole size={14}/></div>
      <span>{scene.item}</span>
      <strong className="num">{total(scene)} <small>{scene.currency}</small></strong>
      <Track count={26} filled={step === 5 ? 15 : 0} state={step > 5 ? "ok" : undefined} wide/>
      <div className="st-pay-btn" data-press={step === 4}>
        {step > 5 ? <><Check size={17}/>Paid</> : step === 5 ? "Confirming on Arc" : <><Wallet size={16}/>Pay with wallet</>}
      </div>
    </div>
  </div>;
}

/** The product, running. Loops through four ways to take a payment. */
export function HeroStage() {
  const [ref, inView] = useInView<HTMLDivElement>("-10% 0px");
  const motion = useMotionOk();
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false);
  const scene = scenes[index];
  const playing = motion && inView && !held;
  const step = useScene(marks, playing, () => setIndex(i => (i + 1) % scenes.length), length);
  const [run, setRun] = useState(0);
  useEffect(() => setRun(n => n + 1), [index, playing]);
  const [x, y] = scene.cursor[step];
  const panes: [string, string, ReactNode][] = [
    ["you", "You", <Merchant scene={scene} step={step}/>],
    ["customer", "Your customer", <Customer scene={scene} step={step}/>],
  ];
  return <figure ref={ref} className="stage" data-step={step} data-side={step < 3 ? "you" : "customer"} aria-label="Sample payments, shown step by step">
    <div className="stage-tabs" role="group" aria-label="Ways to get paid">
      {scenes.map((item, i) => <button key={item.id} type="button" aria-pressed={i === index} onClick={() => { setIndex(i); setHeld(false); }}>
        <item.icon size={17}/><span>{item.tab}</span>
        {i === index && playing && <i key={run} style={{ animationDuration: length + "ms" }}/>}
      </button>)}
    </div>
    <div className="stage-body" aria-hidden="true">
      {panes.map(([id, name, body]) => <div key={id} className="stage-pane" data-pane={id}><small>{name}</small><div key={scene.id}>{body}</div></div>)}
      <div className="stage-got" data-on={step > 5}>
        <TokenLogo currency={scene.currency} size={34}/>
        <span>In your wallet<b className="num">+{show.format(Number(scene.net))} {scene.currency}</b></span>
      </div>
      <svg className="stage-cursor" data-press={step === 2 || step === 4} style={{ left: x + "%", top: y + "%" }} width="22" height="26" viewBox="0 0 22 26"><path d="M2 2v18.6l4.9-4.5 3.3 7.6 3.5-1.5-3.3-7.5h6.7z" fill="#0a0d14" stroke="#fff" strokeWidth="1.7" strokeLinejoin="round"/></svg>
    </div>
    <figcaption><span>Samples only. No money moves.</span><span className="num">Fee {Number(scene.fee)} {scene.currency}</span></figcaption>
  </figure>;
}
