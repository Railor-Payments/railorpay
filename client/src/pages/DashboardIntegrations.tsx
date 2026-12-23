import { useState } from "react";
import { ArrowUpRight, Download } from "lucide-react";
import { Link } from "wouter";
import { Page } from "@/components/desk/Page";
import { CodeBox, CopyLine, Pane } from "@/components/desk/parts";
import { Button } from "@/components/ui/button";
import { quickstart } from "@/lib/quickstart";
import neonHandler from "../../../integrations/neon-handler.ts?raw";
import neonSql from "../../../integrations/neon-schema.sql?raw";
import supabaseHandler from "../../../integrations/supabase-edge-function.ts?raw";
import supabaseSql from "../../../integrations/supabase-schema.sql?raw";

const sdks = {
  node: { name: "Node.js", install: "npm install https://pay.railor.xyz/sdk/railorpay-0.5.1.tgz", code: quickstart.JavaScript, file: "/sdk/railorpay-0.5.1.tgz" },
  python: { name: "Python", install: "pip install https://pay.railor.xyz/sdk/railorpay-0.5.0-py3-none-any.whl", code: quickstart.Python, file: "/sdk/railorpay-0.5.0-py3-none-any.whl" },
};

const stores = {
  supabase: { name: "Supabase", sql: supabaseSql, title: "Add the Edge Function", note: <>Save it as <code>supabase/functions/arcpay-webhook/index.ts</code>, then deploy it.</>, code: supabaseHandler, file: "supabase-edge-function.ts" },
  neon: { name: "Neon", sql: neonSql, title: "Add the handler", note: "Put it in a Next.js or Express API route.", code: neonHandler, file: "neon-handler.ts" },
};

export default function DashboardIntegrations() {
  const [sdk, setSdk] = useState<keyof typeof sdks>("node");
  const [store, setStore] = useState<keyof typeof stores>("supabase");
  const kit = sdks[sdk], place = stores[store];

  return <Page title="Integrations">
    <div className="ways">
      <Link href="/dashboard/payment-links#new"><i data-coin=""><img src="/brand/scene/coin-2.webp" alt="" loading="lazy"/></i><div><b>Payment link</b><p>No code. Make a link and share it anywhere.</p><span>Create one<ArrowUpRight/></span></div></Link>
      <a href="#sdk"><i><img src="/brand/scene/slab.webp" alt="" loading="lazy"/></i><div><b>Hosted checkout</b><p>Create a payment from your server, then send the customer to its checkout page.</p><span>See the code<ArrowUpRight/></span></div></a>
      <Link href="/developers/webhooks"><i><img src="/brand/scene/signal.webp" alt="" loading="lazy" style={{ objectPosition: "50% 30%" }}/></i><div><b>Webhooks</b><p>Your server hears about each payment the moment it changes.</p><span>Add an endpoint<ArrowUpRight/></span></div></Link>
    </div>

    <Pane id="sdk" title="Create a payment from your server" note="Set RAILOR_PAY_SECRET_KEY on your server first." action={<div className="chips" role="group" aria-label="Language">{(Object.keys(sdks) as (keyof typeof sdks)[]).map(key => <button type="button" key={key} aria-pressed={sdk === key} onClick={() => setSdk(key)}>{sdks[key].name}</button>)}</div>}>
      <div className="form">
        <CopyLine text={kit.install} label="Copy install command"/>
        <CodeBox code={kit.code} title={kit.name}/>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline"><a href={kit.file} download><Download/>Download {kit.name} SDK</a></Button>
          <Button asChild variant="ghost"><a href="/docs#sdks" target="_blank" rel="noopener">Read the docs<ArrowUpRight/></a></Button>
        </div>
      </div>
    </Pane>

    <Pane title="Save payments to your database" note="Three steps, then every payment lands in your own table." action={<div className="chips" role="group" aria-label="Database">{(Object.keys(stores) as (keyof typeof stores)[]).map(key => <button type="button" key={key} aria-pressed={store === key} onClick={() => setStore(key)}>{stores[key].name}</button>)}</div>}>
      <ol className="steps-down">
        <li><b>Create the tables</b><CodeBox code={place.sql} title="SQL" label="Copy SQL"/></li>
        <li><b>{place.title}</b><p>{place.note}</p><CodeBox code={place.code} title={place.file} label="Copy code"/></li>
        <li><b>Add the endpoint</b><p>Point a webhook at the address of your function. You get a signing secret once. Save it as <code>WEBHOOK_SECRET</code>.</p><div><Button asChild variant="outline"><Link href="/developers/webhooks">Add an endpoint<ArrowUpRight/></Link></Button></div></li>
      </ol>
    </Pane>
  </Page>;
}
