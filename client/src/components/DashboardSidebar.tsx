import "./merchant-nav.css";
import { LayoutDashboard, CreditCard, Link2, QrCode, FileText, Wallet, Settings, LogOut, HelpCircle, BarChart3, Code2, Key, Webhook, Shield, ArrowLeftRight, Repeat, ArrowDownToLine, Percent, Plug, FlaskConical, UserPlus, Crown, ChevronDown, MoreHorizontal, Users, BadgeCheck } from "lucide-react";
import { Sidebar, SidebarContent, SidebarHeader, SidebarFooter, useSidebar } from "@/components/ui/sidebar";
import { Link, useLocation } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest } from "@/lib/queryClient";
import { useDisconnect } from "wagmi";
import { useMerchantProfile } from "@/hooks/useMerchantProfile";
import { useWalletProviderReady } from "@/lib/WalletProviderContext";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { useState } from "react";

const groups = [
  {title:"", items:[
    { title:"Overview", icon:LayoutDashboard, href:"/dashboard" },
    { title:"Transactions", icon:CreditCard, href:"/dashboard/transactions" },
    { title:"Links", icon:Link2, href:"/dashboard/payment-links" },
    { title:"Invoices", icon:FileText, href:"/dashboard/invoices" },
    { title:"QR codes", icon:QrCode, href:"/dashboard/qr-codes" },
    { title:"Customers", icon:Users, href:"/dashboard/customers" },
    { title:"Reports", icon:BarChart3, href:"/dashboard/reports" }
  ]},
  {title:"Finance", icon:Wallet, items:[
    { title:"Balances", icon:Wallet, href:"/dashboard/treasury" },
    { title:"Payouts", icon:ArrowDownToLine, href:"/dashboard/payouts" },
    { title:"Fees", icon:Percent, href:"/dashboard/fees" },
    { title:"Bridge", icon:ArrowLeftRight, href:"/dashboard/bridge" },
    { title:"Subscriptions", icon:Repeat, href:"/dashboard/subscriptions" }
  ]},
  {title:"Developers", icon:Code2, items:[
    { title:"API access", icon:Key, href:"/developers/api-keys" },
    { title:"Webhooks", icon:Webhook, href:"/developers/webhooks" },
    { title:"Integrations", icon:Plug, href:"/dashboard/integrations" },
    { title:"AI assistant", icon:Code2, href:"/developers/ai-assistant" },
    { title:"Labs", icon:FlaskConical, href:"/dashboard/beta-features#moa" },
    { title:"Docs", icon:HelpCircle, href:"/docs" }
  ]}
];

function Account(){
  const {user,merchant}=useAuth();
  const {displayName,walletAddress,logoUrl}=useMerchantProfile();
  const {disconnect}=useDisconnect();
  const cache=useQueryClient();
  const [error,setError]=useState(false);
  async function logout(wallet=false){
    try{
      await apiRequest("POST","/api/auth/logout",{});
      disconnect();
      cache.clear();
      sessionStorage.setItem("logout","true");
      location.assign(wallet?"/login?method=wallet":"/login");
    } catch {setError(true)}
  }
  const email=user?.email?.endsWith("@wallet.local")?null:user?.email;
  const name=displayName.startsWith("0x")||displayName==="Merchant" ? email?user?.name:"My workspace":displayName;
  return <>
    <DropdownMenu>
      <DropdownMenuTrigger className="merchant-account">
        {logoUrl?<img src={logoUrl} alt=""/>:<span>{name?.[0]?.toUpperCase()||"R"}</span>}
        <div><b>{name}</b><small>{email || (walletAddress?walletAddress.slice(0,6)+"…"+walletAddress.slice(-4):merchant?.name)}</small></div>
        <MoreHorizontal size={17}/>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top" className="w-52">
        <DropdownMenuItem asChild><Link href="/dashboard/premium"><Crown/>Premium</Link></DropdownMenuItem>
        <DropdownMenuItem asChild><Link href="/dashboard/invites"><UserPlus/>Referrals</Link></DropdownMenuItem>
        {!email&&<DropdownMenuItem onSelect={()=>void logout(true)}><Wallet/>Switch wallet</DropdownMenuItem>}
        <DropdownMenuItem data-testid="button-logout" onSelect={()=>void logout()}><LogOut/>Sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    {error&&<small role="alert">Sign out failed. Try again.</small>}
  </>;
}

export function DashboardSidebar(){
  const [path]=useLocation();
  const {isReady}=useWalletProviderReady();
  const {setOpenMobile}=useSidebar();
  const {merchant}=useAuth();
  const {data}=useQuery<{activated:boolean;isVerified:boolean}>({queryKey:["/api/business/activation-status"],retry:false});
  const [open,setOpen]=useState(()=>groups.find(g=>g.items.some(i=>path===i.href.split("#")[0]))?.title);
  const verifyPath=data?.activated?"/dashboard/settings#badge-claim":merchant && !merchant.walletAddress?"/dashboard#receiving-wallet":"/activate";
  const ShieldIcon=data?.isVerified?BadgeCheck:Shield;
  return <Sidebar collapsible="offcanvas">
    <div className="merchant-nav">
      <SidebarHeader><Link data-testid="sidebar-logo" href="/"><img src="/brand/railor-pay.svg" width="128" alt="Railor Pay"/></Link></SidebarHeader>
      <SidebarContent>
        <nav aria-label="Merchant workspace">
          {groups.map(g=><div key={g.title}>
            {g.icon&&<button aria-expanded={open===g.title} onClick={()=>setOpen(open===g.title?"":g.title)}><g.icon/>{g.title}<ChevronDown/></button>}
            {(!g.title||open===g.title)&&g.items.map(({title,href,icon:Icon})=>
              <Link key={href} href={href} aria-current={path===href.split("#")[0]?"page":undefined}><Icon/>{title}</Link>)}
          </div>)}
        </nav>
      </SidebarContent>
      <SidebarFooter>
        <Link href={verifyPath} onClick={()=>setOpenMobile(false)} className="verify-nav"><ShieldIcon/>Verification
          <small data-done={!!data?.activated}>{data?.isVerified?"Verified":data?.activated?"Active":data?"Set up":"View"}</small>
        </Link>
        <Link href="/dashboard/settings" aria-current={path==="/dashboard/settings"?"page":undefined}><Settings/>Settings</Link>
        {isReady&&<Account/>}
      </SidebarFooter>
    </div>
  </Sidebar>;
}
