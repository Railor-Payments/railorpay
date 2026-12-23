import { ArrowDownToLine, ArrowLeftRight, BookOpen, Boxes, ChartNoAxesColumn, FileText, FlaskConical, Key, LayoutGrid, Link2, Package, Percent, Plug, QrCode, ReceiptText, Repeat, Sparkles, Users, Wallet, Webhook, type LucideIcon } from "lucide-react";

export type Place = { title: string; href: string; icon: LucideIcon };
export type Group = { title: string; items: Place[] };

/** Every place in the workspace. The side nav, phone menu and phone bar all read this. */
export const groups: Group[] = [
  { title: "", items: [
    { title: "Overview", icon: LayoutGrid, href: "/dashboard" },
    { title: "Transactions", icon: ReceiptText, href: "/dashboard/transactions" },
    { title: "Links", icon: Link2, href: "/dashboard/payment-links" },
    { title: "Products", icon: Package, href: "/dashboard/products" },
    { title: "Invoices", icon: FileText, href: "/dashboard/invoices" },
    { title: "QR codes", icon: QrCode, href: "/dashboard/qr-codes" },
    { title: "Customers", icon: Users, href: "/dashboard/customers" },
    { title: "Reports", icon: ChartNoAxesColumn, href: "/dashboard/reports" },
    { title: "Projects", icon: Boxes, href: "/dashboard/projects" },
  ] },
  { title: "Finance", items: [
    { title: "Balances", icon: Wallet, href: "/dashboard/treasury" },
    { title: "Payouts", icon: ArrowDownToLine, href: "/dashboard/payouts" },
    { title: "Fees", icon: Percent, href: "/dashboard/fees" },
    { title: "Bridge", icon: ArrowLeftRight, href: "/dashboard/bridge" },
    { title: "Subscriptions", icon: Repeat, href: "/dashboard/subscriptions" },
  ] },
  { title: "Developers", items: [
    { title: "API access", icon: Key, href: "/developers/api-keys" },
    { title: "Webhooks", icon: Webhook, href: "/developers/webhooks" },
    { title: "Integrations", icon: Plug, href: "/dashboard/integrations" },
    { title: "AI assistant", icon: Sparkles, href: "/developers/ai-assistant" },
    { title: "Labs", icon: FlaskConical, href: "/dashboard/beta-features#moa" },
    { title: "Docs", icon: BookOpen, href: "/docs" },
  ] },
];

/** What a merchant can start. `#new` opens the form on the target page. */
export const starts: (Place & { note: string })[] = [
  { title: "Payment link", note: "Share one checkout page", icon: Link2, href: "/dashboard/payment-links#new" },
  { title: "Invoice", note: "Bill a customer by email", icon: FileText, href: "/dashboard/invoices#new" },
  { title: "QR code", note: "Take payment in person", icon: QrCode, href: "/dashboard/qr-codes#new" },
  { title: "Move USDC", note: "Bridge to another network", icon: ArrowLeftRight, href: "/dashboard/bridge" },
];

export function isHere(path: string, href: string) {
  const target = href.split("#")[0];
  if (path === target) return true;
  if (target === "/dashboard/transactions") return path.startsWith("/dashboard/payments");
  if (target === "/dashboard/projects") return path.startsWith("/dashboard/projects/");
  return false;
}
