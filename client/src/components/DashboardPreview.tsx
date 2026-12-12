import { useId, useState } from "react";
import { ArrowUpRight, CircleDollarSign, Clock3, ReceiptText } from "lucide-react";
import { Link } from "wouter";

const periods = {
  week: { label: "7 days", transactions: 256, settlement: "18 sec", points: [2200, 1800, 3600, 3000, 4400, 3800, 5100], ticks: ["Mon", "Thu", "Sun"] },
  month: { label: "30 days", transactions: 1124, settlement: "20 sec", points: [6500, 5500, 10000, 8600, 14500, 12000, 17000, 14900, 21500, 19000], ticks: ["Nov 12", "Nov 27", "Dec 11"] },
};
const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export function DashboardPreview() {
  const [range, setRange] = useState<keyof typeof periods>("week");
  const [active,setActive] = useState<number|null>(null);
  const fill = useId();
  const data = periods[range];
  const periodName = (i:number) => range==="week"?["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"][i]:"Days "+(i*3+1)+"–"+(i*3+3);
  const total = data.points.reduce((sum, value) => sum + value, 0);
  const ceiling = Math.ceil(Math.max(...data.points) / 1000) * 1000;
  const points = data.points.map((value, index) => [20 + index * 560 / (data.points.length - 1), 164 - value * 143 / ceiling]);
  const line = points.map(([x, y]) => x + "," + y).join(" ");
  return <section id="dashboard-preview" className="pay-dashboard-preview pay-width">
    <div className="pay-dashboard-intro">
      <p className="pay-label">Merchant dashboard</p>
      <h2>See every payment in one place.</h2>
      <p>Track payments, manage invoices, and review settlement activity from your workspace.</p>
    </div>
    <div className="pay-dashboard-window">
      <div className="pay-dashboard-toolbar">
        <div><img src="/brand/railor-pay-mark.svg" width="29" height="29" alt="" /><strong>Payment overview</strong></div>
        <span>Sample data</span>
      </div>
      <dl className="pay-dashboard-stats" aria-live="polite">
        <div><dt><CircleDollarSign size={17}/> Total volume</dt><dd>{money.format(total)}</dd></div>
        <div><dt><ReceiptText size={17}/> Transactions</dt><dd>{data.transactions.toLocaleString("en-US")}</dd></div>
        <div><dt><Clock3 size={17}/> Avg. settlement</dt><dd>{data.settlement}</dd></div>
      </dl>
      <figure className="pay-dashboard-chart">
        <figcaption><strong>{active===null?"Payment volume":periodName(active)+" · "+money.format(data.points[active])}</strong><div className="pay-amounts" role="group" aria-label="Dashboard time range">
          {(Object.keys(periods) as Array<keyof typeof periods>).map(key => <button key={key} type="button" onClick={() => {setRange(key);setActive(null)}} aria-pressed={range === key}>{periods[key].label}</button>)}
        </div></figcaption>
        <div className="pay-dashboard-plot">
          <div className="pay-dashboard-axis" aria-hidden="true">{[ceiling, ceiling / 2, 0].map(value => <span key={value}>{money.format(value)}</span>)}</div>
          <svg key={range} viewBox="0 0 600 174" role="group" onMouseLeave={()=>setActive(null)} aria-label={"Sample " + data.label + " payment volume ranges from " + money.format(Math.min(...data.points)) + " to " + money.format(Math.max(...data.points))}>
            <defs><linearGradient id={fill} x1="0" x2="0" y1="0" y2="1" gradientUnits="objectBoundingBox"><stop stopColor="#a12a54" stopOpacity=".24"/><stop offset="1" stopColor="#a12a54" stopOpacity="0"/></linearGradient></defs>
            {[21, 92.5, 164].map(y => <path key={y} d={"M20 " + y + "H580"} stroke="#e8d9d3" vectorEffect="non-scaling-stroke"/>)}
            <polygon points={"20,164 " + line + " 580,164"} fill={"url(#" + fill + ")"}/>
            <polyline className="sample-line" pathLength={1} points={line} fill="none" stroke="#8c234a" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke"/>
            {points.map(([x,y],i)=><g key={x} role="button" tabIndex={0} aria-label={periodName(i)+" "+money.format(data.points[i])}
              onMouseEnter={()=>setActive(i)} onFocus={()=>setActive(i)} onBlur={()=>setActive(null)} onClick={()=>setActive(i)}
              onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();setActive(i)}}}>
              {active===i&&<path d={"M"+x+" 18V164"} stroke="#9e4971" strokeDasharray="4 3"/>}
              <circle cx={x} cy={y} r={active===i?7:4} stroke="white" strokeWidth="1.5" fill="#8c234a"/>
              <rect x={x-280/(points.length-1)} y="0" width={560/(points.length-1)} height="170" fill="transparent" cursor="pointer"/>
            </g>)}
          </svg>
          <div className="pay-dashboard-ticks" aria-hidden="true">{data.ticks.map(tick => <span key={tick}>{tick}</span>)}</div>
        </div>
      </figure>
    </div>
    <Link href="/dashboard" className="pay-secondary pay-dashboard-link">Open merchant dashboard <ArrowUpRight size={16}/></Link>
  </section>;
}
