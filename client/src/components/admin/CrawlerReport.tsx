"use client";

import { useState } from "react";
import { parseCrawlerCsv } from "./crawlerCsv";
import css from "./Visibility.module.css";

const fmt = (value: number) => value.toLocaleString("en-US");

export default function CrawlerReport() {
  const [report, setReport] = useState<ReturnType<typeof parseCrawlerCsv>>();
  const [platform, select] = useState("");
  const [error, fail] = useState("");
  const [loading, wait] = useState(false);
  function clear() {
    setReport(undefined);
    select("");
    fail("");
  }

  async function load(file: File) {
    clear();
    if (file.size > 5 * 1024 * 1024) return fail("Choose a CSV no larger than 5 MB.");
    wait(true);
    try {
      const csv = await file.text();
      try {
        setReport(parseCrawlerCsv(csv));
      } catch (e) {
        fail(e instanceof Error ? e.message : "Check the CSV format.");
      }
    } catch {
      fail("Could not read this local file.");
    } finally {
      wait(false);
    }
  }

  const rows =
    report?.days
      .map(({ day, counts }) => ({
        day,
        count: platform ? (counts[platform] ?? 0) : Object.values(counts).reduce((a, b) => a + b, 0),
      }))
      .reverse() ?? [];
  const max = Math.max(1, ...rows.map((r) => r.count));

  return (
    <>
      <section className={css.card}>
        <h2>Crawler requests</h2>
        <p>
          Import a sanitized CDN log for this site. Only aggregate counts stay in this tab. Nothing is
          uploaded or saved. Switching tabs clears the report.
        </p>
        <p>
          Use one request per row with an ISO date or timestamp, a public path without query parameters and
          the user agent. The optional verified_bot column is for a crawler name verified by your CDN. Remove
          IP addresses, account identifiers and private paths first.
        </p>
        <pre className={css.answer}>
          {"date,path,user_agent,verified_bot\n2026-12-17,/pricing,ClaudeBot/1.0,ClaudeBot"}
        </pre>
        <div className={css.actions}>
          <label>
            Local CSV · 5 MB max
            <input
              style={{ display: "block" }}
              type="file"
              accept=".csv,text/csv"
              disabled={loading}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (file) void load(file);
              }}
            />
          </label>
          {(report || error) && (
            <button type="button" onClick={clear}>
              Clear report
            </button>
          )}
        </div>
        {loading && <p role="status">Reading file…</p>}
        {error && <p role="alert">{error}</p>}
      </section>
      {report && (
        <>
          <div className={css.grid} role="status">
            {[
              ["Requests", report.requests],
              ["Named crawlers", report.named],
              ["CDN labeled", report.verified],
              ["Days in file", report.days.length],
            ].map(([name, n]) => (
              <div className={css.card} key={name}>
                <small>{name}</small>
                <strong>{fmt(Number(n))}</strong>
              </div>
            ))}
          </div>
          <div className={css.split}>
            <section className={css.card}>
              <h2>Requests by source</h2>
              <p>
                Named crawlers include user-agent matches and CDN labels. A user agent can be imitated.
                Unidentified browser traffic stays in Other. Counts measure requests, not unique users or
                citations.
              </p>
              {report.totals.map(([name, count]) => (
                <div className={css.line} key={name}>
                  {name}
                  <span>{fmt(count)}</span>
                </div>
              ))}
            </section>
            <section className={css.card}>
              <div className={css.toolbar}>
                <h2>Daily requests</h2>
                <select
                  aria-label="Filter crawler"
                  value={platform}
                  onChange={(event) => select(event.target.value)}
                >
                  <option value="">All requests</option>
                  {report.totals.map(([name]) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              </div>
              <p>UTC dates present in the file, oldest first.</p>
              <div className={css.chart} aria-hidden>
                {rows.map(({ day, count }) => (
                  <div key={day} title={day + " · " + fmt(count)}>
                    <i style={{ height: (100 * count) / max + "%" }} />
                  </div>
                ))}
              </div>
              <div
                style={{ maxHeight: 280, overflowY: "auto" }}
                tabIndex={0}
                role="region"
                aria-label="Daily request totals"
              >
                {rows.map(({ day, count }) => (
                  <div className={css.line} key={day}>
                    {day}
                    <span>{fmt(count)}</span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </>
      )}
    </>
  );
}
