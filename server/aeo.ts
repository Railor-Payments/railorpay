import { db as payDb } from "./db.js";
const getDb = () => payDb;
const site = "pay";
import { sql } from "drizzle-orm";
import { createHmac, timingSafeEqual, randomBytes } from "node:crypto";
import { asSample, today, type Report, type Sample } from "../shared/aeo/metrics.js";

let setup: Promise<void> | undefined;
async function database() {
  const db = await getDb();
  setup ??= (async () => {
    await db.execute(sql`create table if not exists aeo_entries (
      site text not null, day text not null, slot text not null, data jsonb not null,
      primary key (site, day, slot))`);
    await db.execute(sql`create table if not exists aeo_referrals (
      site text not null, day text not null, visitor text not null, engine text not null, converted boolean default false not null,
      primary key (site,day,visitor))`);
  })().catch((err) => {
    setup = undefined;
    throw err;
  });
  await setup;
  return db;
}

export function authorized(header: string | null | undefined) {
  const key = process.env.AEO_INGEST_SECRET?.trim();
  if (!key || key.length < 32 || !header) return false;
  const a = Buffer.from(header),
    b = Buffer.from("Bearer " + key);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function saveSample(raw: unknown, automated = false) {
  let sample: Sample;
  try {
    sample = asSample(raw);
  } catch {
    return false;
  }
  if (automated && (sample.review !== "auto" || sample.pricing !== "unrated")) return false;
  const db = await database();
  const slot = sample.engine + ":" + sample.question;
  await db.execute(sql`insert into aeo_entries(site,day,slot,data)
    values (${site},${sample.day},${slot},${JSON.stringify(sample)}::jsonb)
    on conflict (site,day,slot) do update set data=excluded.data
    where ${!automated} or (aeo_entries.data->>'review'='auto' and aeo_entries.data->>'pricing'='unrated')`);
  return true;
}

export async function startExperiment() {
  const db = await database();
  await db.execute(sql`insert into aeo_entries(site,day,slot,data) values (${site},${today()},'start','{}')
    on conflict do nothing`);
}
export async function report(): Promise<Report> {
  const db = await database();
  const floor = new Date(Date.now() - 89 * 86400000).toISOString().slice(0, 10);
  const entries = await db.execute(sql`select day,slot,data from aeo_entries
    where site=${site} and day>=${floor} order by day desc,slot`);
  const rows = entries.rows as { day: string; slot: string; data: Sample }[];
  const referrals = await db.execute(sql`select day,engine,count(*)::int as visits,
    count(*) filter(where converted)::int as signups from aeo_referrals where site=${site} and day>=${floor}
    group by day,engine order by day desc`);
  return {
    samples: rows.filter((r) => r.slot !== "start").map((r) => r.data),
    start: rows.find((r) => r.slot === "start")?.day ?? null,
    referrals: referrals.rows as Report["referrals"],
    automation: (process.env.AEO_INGEST_SECRET?.trim().length ?? 0) >= 32,
  };
}

// No cookies, full referrers, account identifiers or raw IPs are stored.
const fallback = randomBytes(32).toString("hex");
let lastCleanup = "";
export async function prune() {
  if (lastCleanup === today()) return;
  const db = await database();
  const floor = new Date(Date.now() - 89 * 86400000).toISOString().slice(0, 10);
  await db.execute(sql`delete from aeo_referrals where site=${site} and day<${floor}`);
  await db.execute(sql`delete from aeo_entries where site=${site} and day<${floor}`);
  lastCleanup = today();
}

export async function attribute(ip: string, ua: string, engine: string | null, signup = false) {
  if ((!engine && !signup) || !ip || ip === "anonymous" || !ua || /bot|crawler|spider|headless/i.test(ua))
    return;
  const day = today();
  const secret =
    process.env.SESSION_SECRET ||
    process.env.CREDENTIALS_ENCRYPTION_KEY ||
    process.env.AEO_INGEST_SECRET ||
    fallback;
  const code = createHmac("sha256", secret)
    .update([site, day, ip, ua.slice(0, 400)].join("\n"))
    .digest("hex");
  const db = await database();
  await prune();
  if (signup) {
    await db.execute(
      sql`update aeo_referrals set converted=true where day=${day} and site=${site} and visitor=${code}`,
    );
  } else {
    await db.execute(
      sql`insert into aeo_referrals(site,day,visitor,engine) values (${site},${day},${code},${engine}) on conflict do nothing`,
    );
  }
}
