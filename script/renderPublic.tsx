// Loaded only by Vite at build/dev time. No merchant data, session or API calls.
import { renderToStaticMarkup } from "react-dom/server";
import { Router } from "wouter";
import Markdown from "react-markdown";
import Landing from "@/pages/Landing";
import Pricing from "@/pages/Pricing";
import Legal from "@/pages/Legal";
import Docs from "@/pages/Docs";
import PayResource from "@/pages/PayResource";
import { policies } from "@/pages/policies";
import { payResources, resourcesReviewed } from "@/lib/payResources";
import { parseGuides, publishGuides } from "@/lib/guideIndex";
import source from "@/lib/pay-guides.md?raw";
import { checkoutAmounts, PLATFORM_FEE_BPS } from "@shared/checkoutFee";
import { providers } from "@/components/FeeComparison";
import type { PublicPage } from "../vite.public";

const origin = "https://pay.railor.xyz";
const rate = PLATFORM_FEE_BPS / 100 + "%";
const guides = publishGuides(source);
const feeExamples = ["100", "1000", "10000"].map(amount => {
  const { fee, net } = checkoutAmounts(amount);
  return "- " + amount + " USDC → " + fee + " USDC fee → " + net + " USDC to the merchant.";
});
const pricing = "Railor Pay charges " + rate + " per payment. Network fees and bridge costs are separate.";
const intro = "Railor Pay, formerly ArcPay Systems, provides hosted stablecoin checkout, payment links, QR codes, invoices and signed webhooks.";
const links = payResources.map(item => "- [" + item.title + "](" + origin + item.path + ")");
const network = "USDC destinations include Arc, Base and Solana. EURC is available on Arc. Availability depends on the merchant, network and mode. The quickstart uses Arc Testnet. Test payments do not transfer real funds.";
const common = [pricing, ...feeExamples, network, "[Integration guide](" + origin + "/docs#introduction)"];

function render(path: string, component: React.ReactElement) {
  return renderToStaticMarkup(<Router ssrPath={path}>{component}</Router>);
}

// Hash fragments aren't sent with HTTP requests. Provide a complete readable
// document to browsers without JS, using the same chapters as the client.
function Documentation() {
  return <><Docs/><noscript><div className="pay-width static-docs">
    <style>{`
      .static-docs { max-width: 740px; padding-block: 32px; overflow-wrap: anywhere; }
      .static-docs article { border-top: 1px solid var(--pay-line); padding-block: 32px; }
      .static-docs :is(p,ol,ul,pre,h4) { margin-block: 1em; }
      .static-docs h2 { font-size: 26px; font-weight: 650; }
      .static-docs h4 { font-size: 18px; font-weight: 600; }
      .static-docs pre { overflow-x: auto; padding: 14px; background: var(--pay-paper); }
      .static-docs :is(ol,ul) { list-style: revert; padding-left: 20px; }
      .static-docs a { text-decoration: underline; color: var(--pay-wine); }
    `}</style>
    {parseGuides(source).map(guide => <article key={guide.id} id={guide.id}>
      <h2>{guide.title}</h2><Markdown>{guide.body}</Markdown>
    </article>)}
  </div></noscript></>;
}

export function renderPublic() {
  const pages: PublicPage[] = [
    {
      path: "/", title: "Railor Pay · Stablecoin checkout for USDC and EURC",
      description: intro + " " + pricing,
      html: render("/", <Landing/>), component: "Landing",
      markdown: ["# Railor Pay", intro, ...common, "Agent checkout is coming soon.",
        "[Pricing](" + origin + "/pricing)", "## Guides, comparisons and tools", ...links].join("\n\n"),
    },
    {
      path: "/pricing", title: "Stablecoin processing fees and payout calculator · Railor Pay",
      description: pricing, html: render("/pricing", <Pricing/>), component: "Pricing",
      markdown: ["# Railor Pay pricing", ...common, "## Published rate examples",
        ...providers.map(p => "- [" + p.name + "](" + (p.pricing || origin + "/pricing") + ") — " + p.rate + " (" + p.basis + ")"),
        "Fees vary by plan and volume. Check each provider’s linked pricing before choosing.",
        ...links].join("\n\n"),
    },
    {
      path: "/docs", title: "Payment API, SDKs and webhooks · Railor Pay docs",
      description: "Create a test checkout, verify payment status, handle webhooks and integrate the Railor Pay API with Node.js or Python.",
      html: render("/docs", <Documentation/>), component: "Docs",
      markdown: guides["llms-full.txt"],
    },
  ];

  for (const kind of Object.keys(policies) as (keyof typeof policies)[]) {
    const path = "/legal/" + kind;
    const { title, summary, sections } = policies[kind];
    pages.push({
      path, title: title + " · Railor Pay", description: summary, component: "Legal",
      html: render(path, <Legal kind={kind}/>),
      markdown: ["# Railor Pay " + title, summary, ...sections.flatMap(s => ["## " + s.title, ...s.paragraphs])].join("\n\n"),
    });
  }
  for (const { path, title, description, sections, links: references } of payResources) {
    pages.push({
      path, title, description, reviewed:resourcesReviewed, component: "PayResource", html: render(path, <PayResource/>),
      markdown: ["# " + title, description, "Reviewed " + resourcesReviewed, ...sections.flatMap(s => ["## " + s.heading, ...s.paragraphs]),
        ...references.map(link => "- [" + link.label + "](" + new URL(link.href, origin).href + ")")].join("\n\n"),
    });
  }
  return {pages, guides};
}
