import type { CSSProperties } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, Redirect, useLocation } from "wouter";
import { ArrowUpRight } from "lucide-react";
import { AdminAuditLogs } from "@/components/admin/AdminAuditLogs";
import { AdminBlocklist } from "@/components/admin/AdminBlocklist";
import { AdminConfig } from "@/components/admin/AdminConfig";
import { AdminEmailControls } from "@/components/admin/AdminEmailControls";
import { AdminInvites } from "@/components/admin/AdminInvites";
import { AdminMerchants, AdminNameChanges, AdminPayments } from "@/components/admin/AdminLists";
import { AdminNotify } from "@/components/admin/AdminNotify";
import Visibility from "@/components/admin/Visibility";
import { AdminDesk, adminGroups } from "@/components/desk/AdminDesk";
import { Page } from "@/components/desk/Page";
import { Scene } from "@/components/desk/Scene";
import { Blank, Pane } from "@/components/desk/parts";
import { PageLoad } from "@/components/rail/Track";
import { apiRequest } from "@/lib/queryClient";

const sections: Record<string, () => JSX.Element> = {
  aeo: Visibility,
  merchants: AdminMerchants,
  payments: AdminPayments,
  "change-requests": AdminNameChanges,
  config: AdminConfig,
  blocklist: AdminBlocklist,
  logs: AdminAuditLogs,
  notifications: AdminNotify,
  invites: AdminInvites,
  email: AdminEmailControls,
};

export default function AdminDashboard() {
  const [location, setLocation] = useLocation();
  const { data: adminUser, isError } = useQuery<{ name?: string; email: string }>({
    queryKey: ["/api/admin/me"],
    queryFn: async () => (await apiRequest("GET", "/api/admin/me")).json(),
    retry: false,
  });

  const handleLogout = async () => {
    try {
      await apiRequest("POST", "/api/admin/logout");
      sessionStorage.setItem("admin_logout", "true");
      setLocation("/admin/login");
    } catch (error) {
      console.error("Logout error:", error);
    }
  };

  if (isError) return <Redirect to="/admin/login"/>;
  if (!adminUser) return <PageLoad/>;

  const section = location.split("/").pop() || "dashboard";
  const Section = sections[section];
  const name = adminUser.name || adminUser.email;
  return <AdminDesk name={name} onLogout={() => void handleLogout()}>
    {Section ? <Section key={section}/> : section === "dashboard" || section === "admin" ? <Overview name={name}/>
      : <Page title="Not found"><Pane flush><Blank title="There is no such section" action={{ label: "Admin overview", href: "/admin/dashboard" }}/></Pane></Page>}
  </AdminDesk>;
}

function Overview({ name }: { name: string }) {
  let n = 0;
  return <Page title="Overview">
    <Scene art="lamps" at="60% 60%" className="relay" aria-label="Admin"><h2>Hello, {name}.</h2><p>Changes you make here affect every merchant.</p></Scene>
    {adminGroups.map(group => <section key={group.title} className="posts">
      <h2>{group.title}</h2>
      <div>{group.items.map(item => <Link key={item.href} href={item.href} style={{ "--i": n++ } as CSSProperties}><item.icon/><b>{item.title}</b><span>{item.note}</span><ArrowUpRight/></Link>)}</div>
    </section>)}
  </Page>;
}
