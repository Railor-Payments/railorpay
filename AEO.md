# Railor Pay answer visibility

Open [the Pay admin dashboard](https://pay.railor.xyz/admin/aeo) as an active admin. This measures monitored answers, independently observed referrals and optional CDN exports. It does not claim to see conversations in consumer apps.

## First run

1. The app database role needs permission to create two PostgreSQL tables on first use. For restricted deployments, provision the two CREATE TABLE statements from `server/aeo.ts` and grant SELECT, INSERT, UPDATE and DELETE on those tables to the app role.
2. Select **Experiment → Start today** once the baseline prompts, models and measurement plan are fixed. This marks day 1 in UTC. It does not publish offers, roll out changes or spend API credits. The dashboard accepts manual answers without any API keys.
3. Use **Answers** to review exact wording and HTTPS citations, record whether a recommendation was made and evaluate price accuracy. Remove private details before saving. Use **Export** to snapshot the current filters before the 90-day rolling window expires.
4. Optionally import a local CDN CSV in **Crawlers** with columns `date,path,user_agent,verified_bot`. Remove personal details, query parameters and private paths before import. The dashboard only displays counts. A request proves neither a citation nor a sale.

## Daily monitoring

GitHub Actions runs `node scripts/aeo.mjs --audit` at 05:17 UTC against https://pay.railor.xyz, with no credentials or model costs. It checks public HTML, robots, sitemap, text references and a Markdown document. Run `node scripts/aeo.mjs` for a dry run. Use `node --test scripts/aeo.test.mjs` for offline API fixtures.

To enable paid searches, set a random **AEO_INGEST_SECRET** of at least 32 characters in this site's server runtime and the matching repository Actions secret. Use a different secret for each site. Never expose it as a client variable. Exa Answer uses only its key. The workflow labels it `answer` because the endpoint selects its own model. Other engines require both a key and a web-search model ID.

| Engine | Actions secret | Actions variable |
| --- | --- | --- |
| [Exa Answer](https://exa.ai/docs/reference/answer) | AEO_EXA_KEY | Fixed in workflow |
| OpenAI Responses | AEO_OPENAI_KEY | AEO_OPENAI_MODEL |
| Anthropic Messages | AEO_ANTHROPIC_KEY | AEO_ANTHROPIC_MODEL |
| Gemini generateContent | AEO_GEMINI_KEY | AEO_GEMINI_MODEL |
| Perplexity Sonar | AEO_PERPLEXITY_KEY | AEO_PERPLEXITY_MODEL |

Set the Actions variable **AEO_ENABLED** to **true** only after setting provider spend limits. The daily run requests ten answers per configured engine. An unavailable Exa response may trigger one extra request per question. HTTP 4xx responses are never retried. Search tools and reruns may incur additional charges. To repair a missing answer on the same UTC day, manually run the workflow on main with its question number (1–10). This runs the selected question across configured engines. Leave it blank to run all questions. Failed requests never count as zero mentions. API results may differ from consumer interfaces. Missing engines and failed days need investigation in the workflow logs.

Prompts are indexed in `shared/aeo/project.json`. Keep their order and wording stable. One answer per question index, engine and UTC day is retained. Automatic reruns preserve human review labels. Manual edits replace the original response. Citation URL queries and fragments are dropped. Count each brand at most once per answer. Share of voice divides brand appearances by all tracked appearances. Pricing phrase detection is a screening heuristic. Accuracy and recommendations use human-reviewed answers only.

## Experiment protocol

- Days 1–7. Log the same questions at the same time. Export the baseline and identify already cited pages. Keep a matched group of pages unchanged.
- Days 8–14. Compare pages with explicit Markdown discovery against comparable unchanged pages. Match exposure and copy. Check request logs separately. Cited canonical URLs cannot prove which representation was retrieved.
- Days 15–21. Test one editorial change on a subset of public guides. Keep matching HTML and Markdown in sync. Record publication dates and compare with untouched guides.
- Days 22–28. Review responses for factual errors, recommendation strength and source changes. Inspect source dates and first observed citation lag. Record version changes and missing samples.
- Days 29–35. Export results. Compare coverage, signups and attribution across models and time windows. A time trend alone cannot establish causality.

This release publishes the public pages together. It cannot retrospectively establish a pre-release baseline. The experiment records subsequent observations. Never serve hidden instructions or make unapproved offers. Any future incentive needs approved terms and identical public eligibility details in every format.

Attribution uses the first eligible AI referrer or a known utm_source (chatgpt, claude, gemini, perplexity or exa) and a daily HMAC of browser and address to estimate same-day new accounts. No new tracking cookie. No cross-day stitching. Users with Do Not Track or Global Privacy Control are excluded. Multiple users behind a shared address, missing referrers, browser changes and untrusted tags can bias estimates. Configure a stable server secret across instances. Cleanup runs on report load, ingestion or attribution. The referral counter is separate from answer samples and does not infer revenue or payment settlement.
