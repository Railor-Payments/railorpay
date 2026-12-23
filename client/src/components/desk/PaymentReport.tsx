import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import type { Payment } from "@shared/schema";
import { TokenLogo } from "@/components/TokenLogo";
import { SleeperChart } from "@/components/rail/SleeperChart";
import { Button } from "@/components/ui/button";
import { useTestMode } from "@/hooks/useTestMode";
import { exportPaymentsToCSV } from "@/lib/csvExport";
import { Amount, Failed, Figures, Pane, RowsWait, money } from "./parts";

const ranges = [7, 30, 90] as const;
const ticks = { 7: 1, 30: 7, 90: 21 };

/** Payments of the current mode, narrowed to a period and a currency. */
export function usePaymentReport() {
  const { testMode } = useTestMode();
  const [days, setDays] = useState<(typeof ranges)[number]>(30);
  const [picked, setPicked] = useState<string | null>(null);
  const { data: payments = [], isLoading, isError, refetch } = useQuery<Payment[]>({
    queryKey: ["/api/payments"],
    staleTime: 30 * 1000, // 30 seconds
    gcTime: 5 * 60 * 1000, // 5 minutes
  });

  const mine = useMemo(() => payments.filter(payment => payment.isTest === testMode || payment.isTest === undefined), [payments, testMode]);
  // Amounts in different currencies are never added together.
  const currencies = useMemo(() => {
    const seen = new Set(mine.map(payment => payment.currency));
    return ["USDC", "EURC", ...Array.from(seen)].filter((code, i, all) => all.indexOf(code) === i && (seen.has(code) || code === "USDC"));
  }, [mine]);
  const currency = picked && currencies.includes(picked) ? picked : currencies.find(code => mine.some(payment => payment.currency === code)) ?? "USDC";

  const report = useMemo(() => {
    const first = new Date();
    first.setHours(0, 0, 0, 0);
    first.setDate(first.getDate() - (days - 1));
    const shown = mine.filter(payment => payment.currency === currency && new Date(payment.createdAt) >= first);
    const paid = shown.filter(payment => payment.status === "confirmed");
    // Open links and transfers still in flight are neither a success nor a failure yet.
    const finished = shown.filter(payment => payment.status !== "created" && payment.status !== "pending");
    const good = finished.filter(payment => payment.status === "confirmed" || payment.status === "refunded");
    const daily = Array.from({ length: days }, (_, i) => {
      const date = new Date(first);
      date.setDate(first.getDate() + i);
      const label = date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
      return { key: date.toDateString(), label, tick: i % ticks[days] === (days === 7 ? 0 : 1) ? label : undefined, volume: 0, count: 0, fees: 0 };
    });
    const byDay = new Map(daily.map(day => [day.key, day]));
    for (const payment of paid) {
      const day = byDay.get(new Date(payment.createdAt).toDateString());
      if (!day) continue;
      day.volume += Number(payment.amount);
      day.count += 1;
      day.fees += Number(payment.platformFee ?? 0);
    }
    const volume = paid.reduce((sum, payment) => sum + Number(payment.amount), 0);
    return {
      shown, daily, volume,
      count: shown.length,
      fees: paid.reduce((sum, payment) => sum + Number(payment.platformFee ?? 0), 0),
      average: paid.length ? volume / paid.length : null,
      success: finished.length ? good.length / finished.length * 100 : null,
    };
  }, [mine, currency, days]);

  return { days, setDays, currency, setCurrency: setPicked, currencies, isLoading, isError, refetch, ...report };
}
export type PaymentReportState = ReturnType<typeof usePaymentReport>;

export function ReportTools({ report }: { report: PaymentReportState }) {
  return <div className="report-tools">
    <div className="chips" role="group" aria-label="Period">{ranges.map(days => <button type="button" key={days} aria-pressed={report.days === days} onClick={() => report.setDays(days)}>{days} days</button>)}</div>
    {report.currencies.length > 1 && <div className="chips" role="group" aria-label="Currency">{report.currencies.map(code => <button type="button" key={code} aria-pressed={report.currency === code} onClick={() => report.setCurrency(code)}><TokenLogo currency={code} size={18}/>{code}</button>)}</div>}
  </div>;
}

export function ExportReport({ report }: { report: PaymentReportState }) {
  return <Button variant="outline" onClick={() => exportPaymentsToCSV(report.shown)} disabled={!report.shown.length}><Download/>Export CSV</Button>;
}

export function PaymentReport({ report, second = "count" }: { report: PaymentReportState; second?: "count" | "fees" }) {
  if (report.isError) return <Pane flush><Failed retry={() => void report.refetch()}>Payments could not load.</Failed></Pane>;
  if (report.isLoading) return <Pane flush><RowsWait rows={6}/></Pane>;
  const { currency, daily } = report;
  const sum = (value: number) => <Amount value={value} currency={currency} logo={false}/>;
  return <>
    <Figures items={[
      { label: "Paid volume", value: sum(report.volume) },
      second === "fees" ? { label: "Platform fees recorded", value: sum(report.fees) } : { label: "Payments", value: report.count },
      { label: "Went through", value: report.success === null ? "—" : `${report.success.toFixed(1)}%` },
      { label: "Average payment", value: report.average === null ? "—" : sum(report.average) },
    ]}/>
    <Pane title="Paid volume per day">
      <SleeperChart key={"v" + report.days + currency} height={300} label={`Paid ${currency} per day`} bars={daily.map(day => ({ label: day.label, tick: day.tick, value: day.volume }))} format={value => `${money(value, value >= 1000 || value === 0 ? 0 : 2)} ${currency}`}/>
    </Pane>
    <Pane title={second === "fees" ? "Platform fees per day" : "Payments per day"}>
      <SleeperChart key={"s" + report.days + currency} height={180} label={second === "fees" ? `Platform fees in ${currency} per day` : "Paid payments per day"} bars={daily.map(day => ({ label: day.label, tick: day.tick, value: second === "fees" ? day.fees : day.count }))} format={value => second === "fees" ? `${money(value, value === 0 ? 0 : 2)} ${currency}` : `${Number.isInteger(value) ? value : value.toFixed(1)} paid`}/>
    </Pane>
  </>;
}
