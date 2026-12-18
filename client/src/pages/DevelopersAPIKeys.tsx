import { useEffect,useRef,useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Copy, KeyRound, ShieldCheck, ArrowUpRight, Sparkles } from "lucide-react";
import { AI_SETUP_PROMPT } from "@/lib/aiSetupPrompt";
import { DashboardHeader } from "@/components/DashboardHeader";
import { DashboardSidebar } from "@/components/DashboardSidebar";
import { SidebarProvider } from "@/components/ui/sidebar";
import { useAuth } from "@/hooks/useAuth";
import { useTestMode } from "@/hooks/useTestMode";
import { labels, permissions, type Permission } from "@shared/payAccess";
import { apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";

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
  const [language, setLanguage] = useState<keyof typeof examples>("JavaScript");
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
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setMessage("Copied.");
    } catch {
      setMessage("Select the text and copy it manually.");
    }
  }
  return (
    <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
      <section className="min-w-0 rounded-2xl border bg-card p-5 sm:p-7">
        <div className="flex items-center justify-between gap-3">
          <KeyRound size={22} />
          <span className="rounded-full bg-muted px-3 py-1 text-sm">
            {mode === "test" ? "Test mode" : "Live mode"}
          </span>
        </div>
        <h2 className="mt-6 text-xl font-semibold">
          {record ? "Server key" : "Create your server key"}
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          One active key per workspace. Revoke it before switching between test
          and live access.
        </p>
        {(secret || record) && (
          <div ref={notice} className="mt-4 rounded-lg border bg-muted/40 p-3">
            {secret&&<p className="mb-2 text-sm font-medium">Copy this key now. It is shown only once.</p>}
            <code className="break-all">{secret || record?.display}</code>
            {secret && (
              <div className="mt-2 flex gap-2">
                <Button size="sm" onClick={() => copy(secret)}>
                  Copy key
                </Button>
                <Button size="sm" variant="outline" onClick={() => copy("RAILOR_PAY_SECRET_KEY=" + secret)}>
                  Copy .env line
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setSecret("");
                    setMessage("");
                  }}
                >
                  I've saved it
                </Button>
              </div>
            )}
          </div>
        )}
        <fieldset disabled={busy} className="mt-6 grid gap-1">
          <legend className="mb-3 font-semibold">Permissions</legend>
          {available.map((scope) => (
            <label
              key={scope}
              className="flex cursor-pointer items-center gap-3 rounded-lg p-2 text-sm hover:bg-muted"
            >
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={selected.includes(scope)}
                onChange={(e) =>
                  setSelected(
                    e.target.checked
                      ? [...selected, scope]
                      : selected.filter((s) => s !== scope),
                  )
                }
              />
              {labels[scope]}
            </label>
          ))}
        </fieldset>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button disabled={busy} onClick={() => save()}>
            {record ? "Save permissions" : "Create pay_ key"}
          </Button>
          {record && (
            <Button
              disabled={busy}
              variant="outline"
              className="text-destructive"
              onClick={() => save(true)}
            >
              Revoke key
            </Button>
          )}
        </div>
        <p role="status" className="mt-3 text-sm">
          {message}
        </p>
      </section>
      <section className="min-w-0 space-y-5">
        <div className="rounded-2xl border border-[#5a0124]/20 bg-[#fbf3f5] p-6">
          <div className="flex items-center gap-2 text-sm font-medium text-[#5a0124]"><Sparkles size={16}/> Set up with one prompt</div>
          <h2 className="mt-2 text-xl font-semibold">Let your AI assistant add Railor Pay</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Paste this into Claude Code, Cursor, Codex or ChatGPT inside your project. It installs the SDK, adds a checkout route and a verified webhook, then asks you to put the key in <code>.env</code>. The prompt never contains your key.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={() => copy(AI_SETUP_PROMPT)}><Copy size={15} className="mr-2"/>Copy setup prompt</Button>
            <Button variant="outline" asChild><a href="/docs#ai-setup">What it does</a></Button>
          </div>
        </div>
        <div className="rounded-2xl bg-[#211a20] p-6 text-white">
          <h2 className="text-xl font-semibold">Or write it yourself</h2>
          <p className="my-3 text-sm leading-relaxed text-white/75">
            Install with <code className="break-all text-orange-100">{language === "Python" ? "pip install https://pay.railor.xyz/sdk/railorpay-0.5.0-py3-none-any.whl" : "npm install https://pay.railor.xyz/sdk/railorpay-0.5.1.tgz"}</code>, then set RAILOR_PAY_SECRET_KEY on your server.
          </p>
          <div className="flex gap-3 border-b border-white/15 pb-3">
            {(["JavaScript", "Python"] as const).map((lang) => (
              <button
                className={language === lang ? "text-white" : "text-white/60"}
                key={lang}
                onClick={() => setLanguage(lang)}
              >
                {lang}
              </button>
            ))}
            <button
              className="ml-auto"
              aria-label="Copy example"
              onClick={() => copy(examples[language])}
            >
              <Copy size={16} />
            </button>
          </div>
          <pre className="mt-4 whitespace-pre-wrap break-words text-sm leading-7 text-orange-100">
            <code>{examples[language]}</code>
          </pre>
        </div>
        <div className="rounded-2xl border bg-card p-6">
          <ShieldCheck size={22} />
          <h3 className="my-2 font-semibold">Keep the key private</h3>
          <p className="text-sm text-muted-foreground">
            Create checkout links on your server. Only send the hosted checkout
            URL to the customer.
          </p>
          <a
            href="/docs"
            className="mt-4 inline-flex items-center gap-2 font-medium"
          >
            SDK documentation <ArrowUpRight size={16} />
          </a>
        </div>
      </section>
    </div>
  );
}

export default function DevelopersAPIKeys() {
  const {merchant}=useAuth();
  const query = useQuery<Access[]>({
    queryKey: [endpoint,merchant?.id],
    queryFn:async()=> (await apiRequest("GET",endpoint)).json(),
    enabled:!!merchant?.id,
    retry: false,
    staleTime: 0,
  });
  return (
    <SidebarProvider>
      <div className="flex h-screen w-full">
        <DashboardSidebar />
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <DashboardHeader title="API access" showSearch={false} />
          <main className="overflow-auto p-4 sm:p-8">
            <div className="mx-auto max-w-6xl">
              <h1 className="mb-6 text-3xl font-semibold tracking-tight">
                API key & permissions
              </h1>
              {query.isLoading ? (
                <p>Loading access…</p>
              ) : query.isError ? (
                <p role="alert">
                  API access unavailable.{" "}
                  <button className="underline" onClick={() => query.refetch()}>
                    Retry
                  </button>
                </p>
              ) : (
                <AccessEditor key={merchant?.id} record={query.data?.[0]} reload={query.refetch} />
              )}
            </div>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
