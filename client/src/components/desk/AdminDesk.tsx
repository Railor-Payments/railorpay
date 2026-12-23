import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { BadgeCheck, Ban, Bell, LayoutGrid, LogOut, Mail, Menu, Radar, ReceiptText, ScrollText, SlidersHorizontal, Ticket, Users } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import type { Group, Place } from "./map";
import "@/styles/desk.css";

export const adminHome = { title: "Overview", icon: LayoutGrid, href: "/admin/dashboard" };
/** Every admin section, with the one line the overview shows about it. */
export const adminGroups: { title: string; items: (Place & { note: string })[] }[] = [
  { title: "Accounts", items: [
    { title: "Merchants", note: "Everyone with an account", icon: Users, href: "/admin/merchants" },
    { title: "Payments", note: "Across all merchants", icon: ReceiptText, href: "/admin/payments" },
    { title: "Name changes", note: "Business names waiting for review", icon: BadgeCheck, href: "/admin/change-requests" },
  ] },
  { title: "Growth", items: [
    { title: "AI visibility", note: "Answers, citations and signups", icon: Radar, href: "/admin/aeo" },
    { title: "Invite codes", note: "Create, copy and expire codes", icon: Ticket, href: "/admin/invites" },
    { title: "Notifications", note: "Message one merchant or all", icon: Bell, href: "/admin/notifications" },
  ] },
  { title: "System", items: [
    { title: "Email", note: "Sending switch, usage and log", icon: Mail, href: "/admin/email" },
    { title: "Configuration", note: "Global settings", icon: SlidersHorizontal, href: "/admin/config" },
    { title: "Blocklist", note: "Blocked wallets, merchants and emails", icon: Ban, href: "/admin/blocklist" },
    { title: "Audit log", note: "Who changed what", icon: ScrollText, href: "/admin/logs" },
  ] },
];

/** The workspace frame with the admin sections in it. */
export function AdminDesk({ name, onLogout, children }: { name: string; onLogout: () => void; children: ReactNode }) {
  const [path] = useLocation();
  const [menu, setMenu] = useState(false);
  useEffect(() => { setMenu(false); window.scrollTo(0, 0); }, [path]);
  const here = (href: string) => path === href || (href === adminHome.href && path === "/admin");
  const link = (item: Group["items"][number], i = 0) => <Link key={item.href} href={item.href} aria-current={here(item.href) ? "page" : undefined} style={{ "--i": i } as CSSProperties}><item.icon/><span>{item.title}</span></Link>;
  const quick = [adminHome, adminGroups[0]!.items[0]!, adminGroups[0]!.items[1]!, adminGroups[1]!.items[1]!];
  let n = 1;
  return <div className="desk" data-area="admin">
    <a className="desk-skip" href="#desk-main">Skip to content</a>
    <aside className="desk-side">
      <Link href="/admin/dashboard" className="desk-logo" aria-label="Railor Pay admin overview"><img src="/brand/railor-pay-light.svg" alt="" width="136" height="33"/><img src="/brand/railor-pay-mark.svg" alt="" width="30" height="30"/></Link>
      <nav className="desk-nav" aria-label="Admin">
        <div>{link(adminHome)}</div>
        {adminGroups.map(group => <div key={group.title} className="desk-group"><p>{group.title}</p>{group.items.map(item => link(item))}</div>)}
      </nav>
      <div className="desk-foot"><div className="desk-who"><span><b>{name}</b><small>Admin</small></span><button type="button" className="desk-icon" aria-label="Sign out" onClick={onLogout}><LogOut/></button></div></div>
    </aside>
    <div className="desk-room">
      <header className="desk-top desk-top-phone">
        <Link href="/admin/dashboard" className="desk-mark" aria-label="Railor Pay admin overview"><img src="/brand/railor-pay-mark.svg" alt="" width="32" height="32"/></Link>
        <span className="flex-1 font-medium">Admin</span>
        <button type="button" className="desk-icon" aria-label="Sign out" onClick={onLogout}><LogOut/></button>
      </header>
      {children}
    </div>
    <nav className="desk-bar" aria-label="Quick navigation">
      {quick.map(item => <Link key={item.href} href={item.href} data-here={here(item.href)} aria-current={here(item.href) ? "page" : undefined}><item.icon/>{item.title === "Invite codes" ? "Invites" : item.title}</Link>)}
      <button type="button" onClick={() => setMenu(true)} aria-haspopup="dialog" data-here={menu}><Menu/>Menu</button>
    </nav>
    <Sheet open={menu} onOpenChange={setMenu}>
      <SheetContent side="right" className="desk-menu">
        <SheetTitle className="sr-only">Admin menu</SheetTitle>
        <SheetDescription className="sr-only">Every admin section.</SheetDescription>
        <div className="phone-menu">
          <img src="/brand/railor-pay-light.svg" alt="Railor Pay" width="128" height="31"/>
          <nav aria-label="All admin sections">
            <div>{link(adminHome)}</div>
            {adminGroups.map(group => <div key={group.title}><p>{group.title}</p>{group.items.map(item => link(item, n++))}</div>)}
          </nav>
        </div>
      </SheetContent>
    </Sheet>
  </div>;
}
