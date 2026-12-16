"use client";

import { useState, useEffect, useRef } from "react";
import { ArrowUpRight, Download, Plus, Radar, RefreshCw, X } from "lucide-react";
import {
  dateOffset,
  engines,
  phases,
  score,
  summarize,
  today,
  type Report,
  type Sample,
} from "@shared/aeo/metrics";
import project from "@shared/aeo/project.json";
import CrawlerReport from "./CrawlerReport";
import css from "./Visibility.module.css";

const countLabel = (n: number, label: string) => n + " " + label + (n === 1 ? "" : "s");
const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) + "%" : "—");
const dayLabel = (d: string) =>
  new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const key = (r: Sample) => [r.day, r.engine, r.question].join(":");
const empty = (): Sample => ({
  day: today(),
  engine: engines[0]!,
  model: "Manual",
  question: 0,
  urls: [],
  text: "",
  review: "auto",
});

export default function Visibility() {
  const [data, setData] = useState<Report>();
  const [engine, select] = useState("");
  const [days, range] = useState(35);
  const [question, filter] = useState(-1);
  const [tab, view] = useState("Overview");
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const [draft, setDraft] = useState(empty);
  const [editing, edit] = useState(false);
  const [sources, links] = useState("");
  const modal = useRef<HTMLDialogElement>(null);

  async function sync(body?: object) {
    wait(true);
    fail("");
    try {
      if (body) {
        const saved = await fetch("/api/admin/aeo", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Aeo": "review" },
          body: JSON.stringify(body),
        });
        if (!saved.ok)
          throw Error(
            saved.status === 400
              ? "Check the date, answer and HTTPS source links."
              : "Save failed. Check your admin session and try again.",
          );
        modal.current?.close();
      }
      const res = await fetch("/api/admin/aeo", { cache: "no-store" });
      if (!res.ok) throw Error("Unable to load the report. Check admin access and database availability.");
      setData(await res.json());
    } catch (e) {
      fail(e instanceof Error ? e.message : "Request failed.");
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void sync();
  }, []);
  function open(sample?: Sample) {
    const row = sample ?? { ...empty(), engine: engine || engines[0]!, question: Math.max(0, question) };
    edit(!!sample);
    setDraft(row);
    links(row.urls.join("\n"));
    fail("");
    modal.current?.showModal();
  }
  const from = dateOffset(today(), 1 - days);
  const selected = (row: { day: string; engine: string }) =>
    row.day >= from && (!engine || row.engine === engine);
  const rows = (data?.samples ?? [])
    .filter((r) => selected(r) && (question < 0 || question === r.question))
    .map(score);
  const stats = summarize(rows);
  const refs = (data?.referrals ?? []).filter(selected);
  const visits = refs.reduce((sum, r) => sum + r.visits, 0);
  const signups = refs.reduce((sum, r) => sum + r.signups, 0);
  const rank = new Map<string, number>();
  rows.forEach((row) => row.own.forEach((url) => rank.set(url, 1 + (rank.get(url) ?? 0))));
  const trend = Array.from({ length: days }, (_, i) => {
    const day = dateOffset(from, i);
    return { day, ...summarize(rows.filter((r) => r.day === day)) };
  });
  const day = data?.start ? Math.floor((Date.parse(today()) - Date.parse(data.start)) / 86400000) + 1 : 0;
  const duplicate = !editing && data?.samples.some((r) => key(r) === key(draft));
  const tiles = [
    ["Visibility", pct(stats.mentions, stats.answers), countLabel(stats.mentions, "brand mention")],
    [
      "Citation rate",
      pct(stats.citations, stats.answers),
      countLabel(stats.citations, "answer") + " with a link",
    ],
    [
      "Share of voice",
      pct(stats.mentions, stats.appearances),
      countLabel(stats.appearances, "brand appearance"),
    ],
    [
      "Recommendations",
      pct(stats.recommendations, stats.reviewed),
      countLabel(stats.reviewed, "reviewed answer"),
    ],
  ];
  function download() {
    const url = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify(
            { site: project.brand, from, through: today(), stats, rows, referrals: refs },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      ),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "aeo-" + today() + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <div className={css.root}>
      <div className={css.toolbar}>
        <div>
          <small>{project.brand} / Intelligence</small>
          <h1>AI visibility</h1>
        </div>
        <div className={css.actions}>
          <button aria-label="Refresh report" disabled={busy} onClick={() => sync()}>
            <RefreshCw size={16} />
          </button>
          <button disabled={!data} onClick={download}>
            <Download size={16} /> Export
          </button>
          <button className={css.primary} disabled={!data || busy} onClick={() => open()}>
            <Plus size={17} /> Add answer
          </button>
        </div>
      </div>
      <div className={css.filters}>
        <select aria-label="Engine" value={engine} onChange={(e) => select(e.target.value)}>
          <option value="">All engines</option>
          {engines.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
        <select aria-label="Date range" value={days} onChange={(e) => range(+e.target.value)}>
          {[7, 14, 35, 90].map((n) => (
            <option key={n} value={n}>
              Last {n} days
            </option>
          ))}
        </select>
        <select aria-label="Buyer question" value={question} onChange={(e) => filter(+e.target.value)}>
          <option value="-1">All buyer questions</option>
          {project.questions.map((q, i) => (
            <option key={q} value={i}>
              {q}
            </option>
          ))}
        </select>
        <span role="status">
          {busy ? "Updating…" : data ? countLabel(stats.answers, "answer") + " · UTC" : "Report unavailable"}
        </span>
      </div>
      {error && <p role="alert">{error}</p>}
      {data && (
        <>
          <div className={css.tabs}>
            {["Overview", "Answers", "Sources", "Crawlers", "Experiment"].map((t) => (
              <button key={t} aria-pressed={t === tab} onClick={() => view(t)}>
                {t}
              </button>
            ))}
          </div>
          {tab === "Crawlers" && <CrawlerReport />}
          {tab === "Overview" && (
            <>
              <div className={css.grid}>
                {tiles.map(([name, value, note]) => (
                  <div className={css.card} key={name}>
                    <b>{name}</b>
                    <strong>{value}</strong>
                    <p>{note}</p>
                  </div>
                ))}
              </div>
              <section className={css.card}>
                <div className={css.toolbar}>
                  <h2>Daily visibility</h2>
                  <p>Share of answers mentioning {project.brand}</p>
                </div>
                {rows.length ? (
                  <>
                    <div className={css.chart}>
                      {trend.map((d) => (
                        <div
                          key={d.day}
                          title={dayLabel(d.day) + " · " + d.mentions + " of " + d.answers + " answers"}
                        >
                          <i
                            style={{
                              height: d.answers ? Math.max(2, (100 * d.mentions) / d.answers) + "%" : "0",
                            }}
                          />
                        </div>
                      ))}
                    </div>
                    <div className={css.toolbar}>
                      <p>{dayLabel(from)}</p>
                      <p>{dayLabel(today())}</p>
                    </div>
                    <details>
                      <summary>Daily counts</summary>
                      {trend
                        .filter((d) => d.answers)
                        .map((d) => (
                          <p key={d.day}>
                            {dayLabel(d.day)} · {d.mentions} mentions · {d.citations} citations · {d.answers}{" "}
                            answers
                          </p>
                        ))}
                    </details>
                  </>
                ) : (
                  <div className={css.empty}>
                    <Radar size={32} />
                    <h3>No answers in this selection</h3>
                    <p>Record an answer or connect the daily monitor in Experiment.</p>
                    <button onClick={() => view("Experiment")}>
                      View setup <ArrowUpRight size={14} />
                    </button>
                  </div>
                )}
              </section>
              <div className={css.split}>
                <section className={css.card}>
                  <h2>Engines</h2>
                  {engines
                    .filter((e) => !engine || e === engine)
                    .map((e) => {
                      const s = summarize(rows.filter((r) => r.engine === e));
                      return (
                        <div className={css.line} key={e}>
                          <b>{e}</b>
                          <span>
                            {countLabel(s.answers, "answer")} · {s.citations} cited
                          </span>
                          <b>{pct(s.mentions, s.answers)}</b>
                        </div>
                      );
                    })}
                  <p>Visibility uses one response per engine, question and UTC day.</p>
                </section>
                <section className={css.card}>
                  <h2>Referral conversions</h2>
                  <strong>{pct(signups, visits)}</strong>
                  <p>
                    {countLabel(visits, "referred visit")} · {countLabel(signups, "new account")}
                  </p>
                  {engines
                    .filter((e) => refs.some((r) => r.engine === e))
                    .map((e) => (
                      <div className={css.line} key={e}>
                        <b>{e}</b>
                        <span>
                          {refs.filter((r) => r.engine === e).reduce((a, r) => a + r.visits, 0)} visits
                        </span>
                        <b>{refs.filter((r) => r.engine === e).reduce((a, r) => a + r.signups, 0)} signups</b>
                      </div>
                    ))}
                  <p>
                    Estimated from the first recognized AI referrer or campaign tag and a same-day signup.
                    Applies to all questions.
                  </p>
                </section>
              </div>
            </>
          )}
          {tab === "Answers" && (
            <section className={css.card}>
              <h2>Buyer questions</h2>
              <p>
                Open a response to review its wording and links. Score recommendations by hand to avoid
                counting passing references.
              </p>
              {project.questions.map((q, i) => {
                if (question !== -1 && i !== question) return null;
                const answers = rows.filter((r) => r.question === i);
                return (
                  <details key={q}>
                    <summary>
                      {q} · {answers.length}
                    </summary>
                    {answers.map((r) => (
                      <div className={css.answer} key={key(r)}>
                        <div className={css.toolbar}>
                          <b>
                            {r.day} · {r.engine} / {r.model}
                          </b>
                          <button onClick={() => open(r)}>Review</button>
                        </div>
                        <p>
                          {r.review === "auto"
                            ? r.mentioned
                              ? "Detected mention"
                              : "No detected mention"
                            : r.review}{" "}
                          · {r.own.length} citations · {r.fact ? "Pricing phrase detected" : "Check pricing"}
                        </p>
                        <div>{r.text}</div>
                        {r.urls.map((u) => (
                          <a key={u} href={u} target="_blank" rel="noreferrer">
                            {u}
                          </a>
                        ))}
                      </div>
                    ))}
                    <button
                      onClick={() => {
                        open();
                        setDraft((prev) => ({ ...prev, question: i }));
                      }}
                    >
                      Record answer
                    </button>
                  </details>
                );
              })}
            </section>
          )}
          {tab === "Sources" && (
            <>
              <section className={css.card}>
                <h2>Cited pages</h2>
                <p>
                  First and latest observation within the selection. Source URLs exclude query strings and
                  fragments.
                </p>
                {!rank.size && <p>No citations for this site in the current selection.</p>}
                {[...rank]
                  .sort((a, b) => b[1] - a[1])
                  .map(([url, n]) => {
                    const hits = rows.filter((r) => r.own.includes(url));
                    return (
                      <div className={css.line} key={url}>
                        <a href={url} target="_blank" rel="noreferrer">
                          {new URL(url).pathname}
                        </a>
                        <span>
                          {hits.at(-1)?.day} → {hits[0]?.day}
                        </span>
                        <b>{n}</b>
                      </div>
                    );
                  })}
              </section>
              <div className={css.split}>
                <section className={css.card}>
                  <h2>Share of voice</h2>
                  <p>Each tracked brand counts at most once per answer.</p>
                  {[project.brand, ...project.competitors].map((name) => {
                    const count =
                      name === project.brand
                        ? stats.mentions
                        : rows.filter((r) => r.rivals.includes(name)).length;
                    return (
                      <div className={css.line} key={name}>
                        <b>{name}</b>
                        <span>{count} mentions</span>
                        <b>{pct(count, stats.appearances)}</b>
                      </div>
                    );
                  })}
                </section>
                <section className={css.card}>
                  <h2>Pricing checks</h2>
                  <strong>
                    {stats.facts} / {stats.mentions}
                  </strong>
                  <p>
                    Mentions containing “{project.fact}” or its pricing signal in the same sentence. Check the
                    original answers for accuracy and context.
                  </p>
                  <h3>Reviewed pricing accuracy</h3>
                  <strong>
                    {pct(
                      rows.filter((r) => r.pricing === "correct").length,
                      rows.filter((r) => r.pricing === "correct" || r.pricing === "incorrect").length,
                    )}
                  </strong>
                  <p>Based on operator reviews. Unrated answers are excluded.</p>
                  <button onClick={() => view("Answers")}>Inspect answers</button>
                </section>
              </div>
            </>
          )}
          {tab === "Experiment" && (
            <section className={css.card}>
              <div className={css.toolbar}>
                <h2>35-day experiment</h2>
                {!day ? (
                  <button disabled={busy} onClick={() => sync({ action: "start" })}>
                    Start today
                  </button>
                ) : (
                  <b>
                    {day > 35 ? "Completed" : "Day " + day + " of 35"} · Started {data.start}
                  </b>
                )}
              </div>
              <p>
                Keep prompts, engines and sampling frequency constant. Stage content changes separately. The
                start date tracks the observation window.
              </p>
              {phases.map((p, i) => {
                const start = dateOffset(data.start || today(), 7 * i);
                const batch = data.start
                  ? data.samples
                      .filter(
                        (r) =>
                          r.day >= start &&
                          r.day < dateOffset(start, 7) &&
                          (!engine || r.engine === engine) &&
                          (question === -1 || question === r.question),
                      )
                      .map(score)
                  : [];
                const s = summarize(batch);
                return (
                  <div key={p} className={css.line}>
                    <b>
                      Week {i + 1} · {p}
                    </b>
                    <span>
                      {s.answers} answers · {s.citations} cited
                    </span>
                    <b>{pct(s.mentions, s.answers)}</b>
                  </div>
                );
              })}
              {data.start && (
                <>
                  <h3>Time to first observed citation</h3>
                  <p>
                    Elapsed days from the start of this experiment, using the selected engines and questions.
                  </p>
                  {project.pages.map((path) => {
                    const first = data.samples
                      .filter(
                        (r) =>
                          r.day >= data.start! &&
                          r.day < dateOffset(data.start!, 35) &&
                          (!engine || r.engine === engine) &&
                          (question === -1 || question === r.question),
                      )
                      .filter((r) => score(r).own.some((u) => new URL(u).pathname === path))
                      .at(-1);
                    return (
                      <div className={css.line} key={path}>
                        <b>{path}</b>
                        <span>
                          {first
                            ? first.engine +
                              " · " +
                              Math.round((Date.parse(first.day) - Date.parse(data.start!)) / 86400000) +
                              "d"
                            : "Not observed"}
                        </span>
                      </div>
                    );
                  })}
                </>
              )}
              <h3>Format comparison</h3>
              <p>
                Observed citations by URL across the selected answers. Separate Markdown URLs count as
                Markdown. Negotiated responses at canonical URLs cannot be distinguished.
              </p>
              {["Canonical or other", "Markdown", "Text reference"].map((format) => {
                const hits = rows.filter((r) =>
                  r.own.some(
                    (u) =>
                      (u.endsWith(".md")
                        ? "Markdown"
                        : u.endsWith(".txt")
                          ? "Text reference"
                          : "Canonical or other") === format,
                  ),
                );
                return (
                  <div key={format} className={css.line}>
                    <b>{format}</b>
                    <span>{countLabel(hits.length, "answer")}</span>
                    <b>{pct(hits.length, rows.length)}</b>
                  </div>
                );
              })}
              <h3>Daily monitor</h3>
              <p>
                {data.automation
                  ? "Ingestion key configured. Check GitHub Actions for run results."
                  : "Manual entry available. Set a matching AEO_INGEST_SECRET on the server and in GitHub Actions to accept scheduled answers."}
              </p>
              <p>
                Configure engine keys and model IDs in GitHub Actions before running paid searches. The
                repository’s AEO guide lists the settings. API answers can differ from the consumer apps.
              </p>
              <h3>Pages to check</h3>
              {project.pages.map((path) => (
                <a key={path} href={project.origin + path} target="_blank" rel="noreferrer">
                  {project.origin + path}
                </a>
              ))}
            </section>
          )}
        </>
      )}
      <dialog ref={modal} className={css.modal} aria-label="Answer editor">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sync({
              ...draft,
              urls: sources
                .split("\n")
                .map((s) => s.trim())
                .filter(Boolean),
            });
          }}
        >
          <div className={css.toolbar}>
            <h2>{editing ? "Review answer" : "Record answer"}</h2>
            <button type="button" aria-label="Close" onClick={() => modal.current?.close()}>
              <X size={16} />
            </button>
          </div>
          <label>
            Question
            <select
              disabled={editing}
              value={draft.question}
              onChange={(e) => setDraft({ ...draft, question: +e.target.value })}
            >
              {project.questions.map((q, i) => (
                <option value={i} key={q}>
                  {q}
                </option>
              ))}
            </select>
          </label>
          <div className={css.split}>
            <label>
              Engine
              <select
                value={draft.engine}
                disabled={editing}
                onChange={(e) => setDraft({ ...draft, engine: e.target.value })}
              >
                {engines.map((e) => (
                  <option key={e}>{e}</option>
                ))}
              </select>
            </label>
            <label>
              Date (UTC)
              <input
                required
                type="date"
                value={draft.day}
                min={dateOffset(today(), -89)}
                max={today()}
                disabled={editing}
                onChange={(e) => setDraft({ ...draft, day: e.target.value })}
              />
            </label>
          </div>
          <label>
            Model
            <input
              required
              maxLength={100}
              value={draft.model}
              onChange={(e) => setDraft({ ...draft, model: e.target.value })}
            />
          </label>
          <label>
            Public answer only · remove personal information
            <textarea
              required
              rows={5}
              maxLength={12000}
              value={draft.text}
              onChange={(e) => setDraft({ ...draft, text: e.target.value })}
            />
          </label>
          <label>
            Sources · one HTTPS URL per line
            <textarea rows={2} value={sources} onChange={(e) => links(e.target.value)} />
          </label>
          <label>
            Review
            <select
              value={draft.review}
              onChange={(e) => setDraft({ ...draft, review: e.target.value as Sample["review"] })}
            >
              <option value="auto">Automatic mention detection</option>
              <option value="recommended">Recommended</option>
              <option value="mentioned">Mention only</option>
              <option value="absent">Absent</option>
            </select>
          </label>
          <label>
            Pricing accuracy
            <select
              value={draft.pricing ?? "unrated"}
              onChange={(e) => setDraft({ ...draft, pricing: e.target.value as Sample["pricing"] })}
            >
              <option value="unrated">No pricing review</option>
              <option value="correct">Correct</option>
              <option value="incorrect">Incorrect</option>
            </select>
          </label>
          {duplicate && <p role="alert">This answer already exists. Open it under Answers to review it.</p>}
          {error && <p role="alert">{error}</p>}
          <button disabled={busy || !!duplicate} className={css.primary}>
            Save answer
          </button>
        </form>
      </dialog>
    </div>
  );
}
