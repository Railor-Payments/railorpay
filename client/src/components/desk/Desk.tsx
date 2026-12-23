import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, LayoutGrid, Menu, PanelLeft, Plus, ReceiptText, Settings, ShieldCheck, Wallet } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { NotificationDropdown } from "@/components/NotificationDropdown";
import { TestModeToggle } from "@/components/TestModeToggle";
import { WorkspaceAlerts } from "@/components/WorkspaceAlerts";
import { useMedia } from "@/components/rail/motion";
import { useAuth } from "@/hooks/useAuth";
import { useWalletProviderReady } from "@/lib/WalletProviderContext";
import { Account } from "./Account";
import { Businesses } from "./Businesses";
import { groups, isHere, starts, type Place } from "./map";
import "@/styles/desk.css";

const Tools = createContext<HTMLElement | null>(null);
/** Where a page puts its search box, so the bar itself never remounts. */
export const useDeskTools = () => useContext(Tools);

const THIN = "railor-pay:nav-thin";

export function Desk({ children }: { children: ReactNode }) {
  const [path] = useLocation();
  const phone = useMedia("(max-width: 899px)");
  const [thin, setThin] = useState(() => localStorage.getItem(THIN) === "1");
  const [menu, setMenu] = useState(false);
  const [create, setCreate] = useState(false);
  const [tools, setTools] = useState<HTMLElement | null>(null);

  useEffect(() => { setMenu(false); setCreate(false); window.scrollTo(0, 0); }, [path]);

  const toggle = useCallback(() => {
    if (phone) return setMenu(open => !open);
    setThin(now => { localStorage.setItem(THIN, now ? "0" : "1"); return !now; });
  }, [phone]);

  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "b" || !(event.metaKey || event.ctrlKey)) return;
      event.preventDefault();
      toggle();
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [toggle]);

  return <Tools.Provider value={tools}>
    <div className="desk" data-nav={thin ? "thin" : "full"} data-testid="page-dashboard">
      <a className="desk-skip" href="#desk-main">Skip to content</a>
      <aside className="desk-side">
        <Link href="/dashboard" className="desk-logo" data-testid="sidebar-logo" aria-label="Railor Pay overview">
          <img src="/brand/railor-pay-light.svg" alt="" width="136" height="33"/>
          <img src="/brand/railor-pay-mark.svg" alt="" width="30" height="30"/>
        </Link>
        <Businesses/>
        <SideNav path={path} thin={thin}/>
        <SideFoot path={path}/>
      </aside>
      <div className="desk-room">
        <header className="desk-top">
          <button type="button" className="desk-icon desk-fold" onClick={toggle} aria-label={thin ? "Widen navigation" : "Narrow navigation"} aria-expanded={!thin} data-testid="button-sidebar-toggle"><PanelLeft/></button>
          <Link href="/dashboard" className="desk-mark" aria-label="Railor Pay overview"><img src="/brand/railor-pay-mark.svg" alt="" width="32" height="32"/></Link>
          <div className="desk-tools" ref={setTools}/>
          <TestModeToggle forceDemo={path === "/dashboard/beta-features"}/>
          <NotificationDropdown/>
        </header>
        <WorkspaceAlerts/>
        {children}
      </div>
      <nav className="desk-bar" aria-label="Quick navigation">
        <BarLink path={path} place={{ title: "Overview", href: "/dashboard", icon: LayoutGrid }}/>
        <BarLink path={path} place={{ title: "Payments", href: "/dashboard/transactions", icon: ReceiptText }}/>
        <button type="button" className="desk-new" onClick={() => setCreate(true)} aria-label="Create something new" aria-haspopup="dialog"><span><Plus/></span></button>
        <BarLink path={path} place={{ title: "Balances", href: "/dashboard/treasury", icon: Wallet }}/>
        <button type="button" onClick={() => setMenu(true)} aria-haspopup="dialog" data-here={menu}><Menu/>Menu</button>
      </nav>
      <Sheet open={create} onOpenChange={setCreate}>
        <SheetContent side="bottom" className="desk-create">
          <SheetTitle>What do you need?</SheetTitle>
          <SheetDescription className="sr-only">Pick what to create.</SheetDescription>
          <div className="starts">{starts.map((item, i) => <Link key={item.href} href={item.href} onClick={() => setCreate(false)} style={{ "--i": i } as CSSProperties}><item.icon/><b>{item.title}</b><span>{item.note}</span></Link>)}</div>
        </SheetContent>
      </Sheet>
      <Sheet open={menu} onOpenChange={setMenu}>
        <SheetContent side="right" className="desk-menu">
          <SheetTitle className="sr-only">Workspace menu</SheetTitle>
          <SheetDescription className="sr-only">Every section of the merchant workspace.</SheetDescription>
          <PhoneMenu path={path}/>
        </SheetContent>
      </Sheet>
    </div>
  </Tools.Provider>;
}

function BarLink({ path, place }: { path: string; place: Place }) {
  const here = isHere(path, place.href);
  return <Link href={place.href} aria-current={here ? "page" : undefined} data-here={here}><place.icon/>{place.title}</Link>;
}

function SideNav({ path, thin }: { path: string; thin: boolean }) {
  const box = useRef<HTMLElement>(null);
  const [open, setOpen] = useState<string | undefined>(() => groups.find(group => group.title && group.items.some(item => isHere(path, item.href)))?.title);
  const [mark, setMark] = useState<number | null>(null);

  // Arriving on a page inside a closed group opens that group.
  useEffect(() => {
    const home = groups.find(group => group.items.some(item => isHere(path, item.href)));
    if (home?.title) setOpen(home.title);
  }, [path]);

  useLayoutEffect(() => {
    const nav = box.current;
    if (!nav) return;
    const place = () => {
      const here = nav.querySelector<HTMLElement>('a[aria-current="page"]');
      const shut = here?.closest(".desk-fold-group")?.getAttribute("data-open") === "false" && !thin;
      setMark(here && !shut ? here.getBoundingClientRect().top - nav.getBoundingClientRect().top + nav.scrollTop : null);
    };
    place();
    const settle = setTimeout(place, 380);
    return () => clearTimeout(settle);
  }, [path, open, thin]);

  return <nav className="desk-nav" aria-label="Merchant workspace" ref={box}>
    <i className="desk-here" aria-hidden="true" style={{ transform: `translateY(${mark ?? 0}px)`, opacity: mark === null ? 0 : 1 }}/>
    {groups.map(group => group.title
      ? <div key={group.title} className="desk-fold-group" data-open={open === group.title}>
          <button type="button" aria-expanded={thin || open === group.title} onClick={() => setOpen(open === group.title ? undefined : group.title)}>{group.title}<ChevronDown/></button>
          <div><div>{group.items.map(item => <NavLink key={item.href} path={path} place={item} thin={thin}/>)}</div></div>
        </div>
      : <div key="main">{group.items.map(item => <NavLink key={item.href} path={path} place={item} thin={thin}/>)}</div>)}
  </nav>;
}

function NavLink({ path, place, thin }: { path: string; place: Place; thin: boolean }) {
  return <Link href={place.href} aria-current={isHere(path, place.href) ? "page" : undefined} title={thin ? place.title : undefined}><place.icon/><span>{place.title}</span></Link>;
}

/** Verification has three homes depending on how far the merchant is. */
function useVerify() {
  const { merchant } = useAuth();
  const { data } = useQuery<{ activated: boolean; isVerified: boolean }>({ queryKey: ["/api/business/activation-status"], retry: false });
  return useMemo(() => ({
    href: data?.activated ? "/dashboard/settings#verification" : merchant && !merchant.walletAddress ? "/dashboard/settings#wallets" : "/activate",
    label: data?.isVerified ? "Verified" : data?.activated ? "Active" : "Set up",
    done: !!data?.activated,
  }), [data, merchant]);
}

function SideFoot({ path }: { path: string }) {
  const verify = useVerify();
  const { isReady } = useWalletProviderReady();
  return <div className="desk-foot">
    <Link href={verify.href} title="Verification"><ShieldCheck/><span>Verification</span><small className="lamp" data-tone={verify.done ? "ok" : "wait"}>{verify.label}</small></Link>
    <Link href="/dashboard/settings" title="Settings" aria-current={path === "/dashboard/settings" ? "page" : undefined}><Settings/><span>Settings</span></Link>
    {isReady && <Account/>}
  </div>;
}

function PhoneMenu({ path }: { path: string }) {
  const verify = useVerify();
  const { isReady } = useWalletProviderReady();
  let n = 0;
  return <div className="phone-menu">
    <img src="/brand/railor-pay-light.svg" alt="Railor Pay" width="128" height="31"/>
    <Businesses/>
    <nav aria-label="All sections">
      {groups.map(group => <div key={group.title || "main"}>
        {group.title && <p>{group.title}</p>}
        {group.items.map(item => <Link key={item.href} href={item.href} aria-current={isHere(path, item.href) ? "page" : undefined} style={{ "--i": n++ } as CSSProperties}><item.icon/>{item.title}</Link>)}
      </div>)}
      <div>
        <p>Account</p>
        <Link href={verify.href} style={{ "--i": n++ } as CSSProperties}><ShieldCheck/>Verification<small className="lamp" data-tone={verify.done ? "ok" : "wait"}>{verify.label}</small></Link>
        <Link href="/dashboard/settings" aria-current={path === "/dashboard/settings" ? "page" : undefined} style={{ "--i": n++ } as CSSProperties}><Settings/>Settings</Link>
      </div>
    </nav>
    {isReady && <Account/>}
  </div>;
}


