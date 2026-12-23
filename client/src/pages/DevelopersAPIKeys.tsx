import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight } from "lucide-react";
import { labels, permissions, type Permission } from "@shared/payAccess";
import { Page } from "@/components/desk/Page";
import { CodeBox, CopyButton, CopyLine, Failed, Pane, RowsWait, Status } from "@/components/desk/parts";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { useTestMode } from "@/hooks/useTestMode";
import { AI_SETUP_PROMPT } from "@/lib/aiSetupPrompt";
import { apiRequest } from "@/lib/queryClient";

const endpoint = "/api/developers/api-keys";
type Access = {
  mode: "test" | "live";
  display: string;
  permissions: Permission[];
};
const examples = {
  JavaScript:
    'import RailorPay from "railorpay";\nconst pay = new RailorPay(process.env.RAILOR_PAY_SECRET_KEY);\nconst item = await pay.products.create({ name: "Studio pass", price: "100.00" });\nconst { checkout_url } = await pay.products.checkout(item.id);',
  Python:
    'import os, railorpay\npay = railorpay.RailorPay(os.environ["RAILOR_PAY_SECRET_KEY"])\nitem = pay.products.create(name="Studio pass", price="100.00")\nurl = pay.products.checkout(item["id"])["checkout_url"]',
};

function AccessEditor({
  record,
  reload,
}: {
  record?: Access;
  reload: () => Promise<unknown>;
}) {
  const { testMode } = useTestMode();
  const mode = record?.mode ?? (testMode ? "test" : "live");
  const [selected, setSelected] = useState<Permission[]>(
    record?.permissions ?? [
      "products:read",
      "products:write",
      "payments:create",
      "payments:read",
    ],
  );
  const [secret, setSecret] = useState("");
  const notice=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(secret)notice.current?.scrollIntoView({block:"center",behavior:"instant"});
  },[secret]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const available = permissions.filter(
    (p) => mode === "live" || p !== "webhooks:manage",
  );
  async function save(revoke = false) {
    if (
      busy ||
      (revoke &&
        !confirm(
          "Revoke this key? Connected services will lose access immediately.",
        ))
    )
      return;
    setBusy(true);
    setMessage("");
    try {
      const response = await apiRequest(
        revoke ? "DELETE" : record ? "PUT" : "POST",
        endpoint + (record || revoke ? "" : "/create"),
        revoke
          ? undefined
          : {
              mode,
              permissions: selected.filter((p) => available.includes(p)),
            },
      );
      const result = await response.json();
      if (result.key) setSecret(result.key);
      if (revoke) {
        setSecret("");
        setSelected([]);
      }
      setMessage(
        revoke
          ? "Key revoked."
          : result.key
            ? "Save the key now. You cannot reveal it again."
            : "Permissions saved.",
      );
      await reload();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Unable to save.");
    } finally {
      setBusy(false);
    }
  }
  return <Pane title={record ? "Your server key" : "Create your server key"} note={record ? "One key per workspace. Revoke it to switch between test and live." : "You get one key per workspace."} action={<Status value={mode} label={mode === "test" ? "Test" : "Live"} tone={mode === "test" ? "wait" : "ok"}/>}>
    <div className="form">
      {secret ? <div ref={notice} className="key-new">
        <b>Copy this key now. It is shown only once.</b>
        <CopyLine text={secret} label="Copy key"/>
        <div className="flex flex-wrap gap-2">
          <CopyButton text={"RAILOR_PAY_SECRET_KEY=" + secret} label="Copy .env line"/>
          <Button size="sm" variant="ghost" onClick={() => { setSecret(""); setMessage(""); }}>I saved it</Button>
        </div>
      </div> : record && <p className="key-old"><code>{record.display}</code></p>}
      <fieldset disabled={busy} className="grid gap-1">
        <legend className="mb-1.5 text-[.9375rem] font-medium">What it may do</legend>
        <div className="grants">{available.map(scope => <label key={scope} className="check">
          <input type="checkbox" checked={selected.includes(scope)} onChange={event => setSelected(event.target.checked ? [...selected, scope] : selected.filter(item => item !== scope))}/>
          <span>{labels[scope]}</span>
        </label>)}</div>
      </fieldset>
      <div className="flex flex-wrap items-center gap-2">
        <Button disabled={busy} onClick={() => save()}>{busy ? "Saving…" : record ? "Save permissions" : "Create key"}</Button>
        {record && <Button disabled={busy} variant="ghost" onClick={() => save(true)}>Revoke key</Button>}
        <p role="status" className="hint">{secret ? "" : message}</p>
      </div>
    </div>
  </Pane>;
}

function BuildWithIt() {
  const [language, setLanguage] = useState<keyof typeof examples>("JavaScript");
  const install = language === "Python" ? "pip install https://pay.railor.xyz/sdk/railorpay-0.5.0-py3-none-any.whl" : "npm install https://pay.railor.xyz/sdk/railorpay-0.5.1.tgz";
  return <>
    <section className="pane prompt-pane">
      <img src="/brand/scene/line.webp" alt="" loading="lazy"/>
      <div>
        <h2>Let your AI editor do it</h2>
        <p>Paste one prompt into Claude Code, Cursor, Codex or ChatGPT. It adds checkout and a verified webhook to your project. Your key is never in the prompt.</p>
        <div className="flex flex-wrap gap-2"><CopyButton text={AI_SETUP_PROMPT} label="Copy setup prompt" variant="default" size="default"/><Button variant="ghost" asChild><a href="/docs#ai-setup">What it does</a></Button></div>
      </div>
    </section>
    <Pane title="Or write it yourself" action={<div className="chips" role="group" aria-label="Language">{(["JavaScript", "Python"] as const).map(name => <button type="button" key={name} aria-pressed={language === name} onClick={() => setLanguage(name)}>{name}</button>)}</div>}>
      <div className="form">
        <CopyLine text={install} label="Copy install command"/>
        <CodeBox title={language} code={examples[language]} label="Copy example"/>
        <p className="hint">Keep the key on your server and send customers only the checkout link. <a className="text-link" href="/docs">SDK docs<ArrowUpRight className="inline w-4"/></a></p>
      </div>
    </Pane>
  </>;
}

export default function DevelopersAPIKeys() {
  const { merchant } = useAuth();
  const query = useQuery<Access[]>({
    queryKey: [endpoint, merchant?.id],
    queryFn: async () => (await apiRequest("GET", endpoint)).json(),
    enabled: !!merchant?.id,
    retry: false,
    staleTime: 0,
  });
  return <Page title="API access">
    <div className="pane-pair" data-even="true" data-lean="start">
      <div className="grid min-w-0 content-start gap-4">{query.isLoading ? <Pane flush><RowsWait/></Pane>
        : query.isError ? <Pane flush><Failed retry={() => void query.refetch()}>API access could not load.</Failed></Pane>
        : <AccessEditor key={merchant?.id} record={query.data?.[0]} reload={query.refetch}/>}</div>
      <div className="grid min-w-0 content-start gap-4"><BuildWithIt/></div>
    </div>
  </Page>;
}
