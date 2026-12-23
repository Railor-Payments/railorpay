import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { Link } from "wouter";
import { Figure } from "@/components/rail/Figure";
import { SleeperChart } from "@/components/rail/SleeperChart";

const periods = {
  week: { label: "7 days", transactions: 256, settlement: "18 sec", points: [2200, 1800, 3600, 3000, 4400, 3800, 5100] },
  month: { label: "30 days", transactions: 1124, settlement: "20 sec", points: [6500, 5500, 10000, 8600, 14500, 12000, 17000, 14900, 21500, 19000] },
};
const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const count = (value: number) => Math.round(value).toLocaleString("en-US");

export function DashboardPreview() {
  const [range, setRange] = useState<keyof typeof periods>("week");
  const data = periods[range];
  const total = data.points.reduce((sum, value) => sum + value, 0);
  const bars = data.points.map((value, i) => range === "week"
    ? { value, label: days[i], tick: days[i].slice(0, 3) }
    : { value, label: "Days " + (i * 3 + 1) + "–" + (i * 3 + 3), tick: i % 3 ? undefined : "Day " + (i * 3 + 1) });
  return <section id="dashboard-preview" className="nightfall dark">
    <img src="/brand/scene/lamps.webp" alt="" loading="lazy" width="2200" height="1238"/>
    <div className="wrap">
      <div className="head"><h2 data-reveal-lines><span>See every payment</span><span>in one place.</span></h2>
        <Link href="/dashboard" className="btn btn-white">Open merchant dashboard <ArrowRight size={17}/></Link></div>
      <div className="view" data-reveal>
        <div className="view-top"><span><img src="/brand/railor-pay-mark.svg" width="26" height="26" alt=""/><b>Payment overview</b></span><span>Sample data</span></div>
        <div className="view-body">
          <dl aria-live="polite">
            <div><dt>Total volume</dt><dd><Figure value={total} format={money.format}/></dd></div>
            <div><dt>Transactions</dt><dd><Figure value={data.transactions} format={count}/></dd></div>
            <div><dt>Average settlement</dt><dd className="num">{data.settlement}</dd></div>
          </dl>
          <figure>
            <figcaption><b>Payment volume</b><div className="segs" role="group" aria-label="Dashboard time range">
              {(Object.keys(periods) as Array<keyof typeof periods>).map(key => <button key={key} type="button" onClick={() => setRange(key)} aria-pressed={range === key}>{periods[key].label}</button>)}
            </div></figcaption>
            <SleeperChart key={range} bars={bars} format={money.format} height={250} label={"Sample " + data.label + " payment volume"}/>
          </figure>
        </div>
      </div>
    </div>
  </section>;
}
