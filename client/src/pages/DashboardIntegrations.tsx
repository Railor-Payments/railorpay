import { quickstart } from "@/lib/quickstart";
import { useState } from "react";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { DashboardSidebar } from "@/components/DashboardSidebar";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TestModeToggle } from "@/components/TestModeToggle";
import { StatusIndicator } from "@/components/StatusIndicator";
import { Plug, Copy, Check, ExternalLink, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { cn } from "@/lib/utils";

export default function DashboardIntegrations() {
  const { toast } = useToast();
  const [copied, setCopied] = useState<string | null>(null);
  const [selectedEvents, setSelectedEvents] = useState<string[]>([
    "payment.intent.completed",
    "invoice.paid",
    "payout.completed",
  ]);

  const { data: subscriptions = [] } = useQuery<any[]>({
    queryKey: ["/api/webhooks/subscriptions"],
  });

  const webhookSecret = subscriptions[0]?.secret || "your-webhook-secret";

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopied(id);
    toast({ title: "Copied", description: "Copied to clipboard" });
    setTimeout(() => setCopied(null), 2000);
  };

  const style = {
    "--sidebar-width": "var(--sidebar-width-expanded, 260px)",
    "--sidebar-width-icon": "var(--sidebar-width-collapsed, 72px)",
  };

  // Get webhook URL
  const webhookUrl = "https://pay.railor.xyz/api/webhooks/arcpay";

  return (
    <SidebarProvider style={style as React.CSSProperties}>
      <div className="flex h-screen w-full">
        <DashboardSidebar />
        <div className="flex flex-col flex-1 overflow-hidden">
          <header 
            className="flex items-center justify-between gap-4 px-6 border-b border-border bg-card flex-shrink-0"
            style={{ height: 'var(--app-header-height)' }}
          >
            <div className="flex items-center gap-3">
              <SidebarTrigger className="h-6 w-6" />
              <h1 className="text-base font-semibold leading-tight">Integrations</h1>
            </div>
            <div className="flex items-center gap-2">
              <StatusIndicator />
              <TestModeToggle />
            </div>
          </header>

          <main className="flex-1 overflow-auto bg-background">
            <div className="max-w-[1200px] mx-auto px-6 py-8">
              {/* Page Header */}
              <div className="mb-8">
                <h2 className="text-2xl font-semibold mb-2">Integration Options</h2>
                <p className="text-sm text-muted-foreground">
                  Choose the integration method that works best for your needs.
                </p>
              </div>

              {/* Primary Options - Grid Layout */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
                {/* 1. Hosted Checkout (Recommended) */}
                <Card className="border border-border rounded-[14px] transition-all duration-150 hover:border-border/80 hover:shadow-[0_4px_12px_rgba(16,24,40,0.06)]">
                  <CardHeader className="pb-4">
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <CardTitle className="text-lg font-semibold">Hosted Checkout</CardTitle>
                      <Badge 
                        className="bg-[#eef4ff] text-[#3538cd] border-[#c7d7fe] text-xs font-medium px-2 py-0.5 rounded-full"
                      >
                        Recommended
                      </Badge>
                    </div>
                    <CardDescription className="text-sm">
                      No code required. Redirect customers to our secure checkout page.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <p className="text-sm text-muted-foreground">
                      Create a payment and redirect customers to the checkout URL. Perfect for quick integrations.
                    </p>
                    
                    {/* Code Block - Secondary */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-muted-foreground"><a href="/sdk/railorpay-0.5.0.tgz" download>Download Node.js SDK ↓</a></span>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 px-2 text-xs"
                          onClick={() => copyToClipboard(quickstart.JavaScript, "hosted-checkout")}
                        >
                          {copied === "hosted-checkout" ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        </Button>
                      </div>
                      <div className="bg-[#f8fafc] border border-[#e4e7ec] rounded-[10px] p-3.5">
                        <pre className="text-[13px] font-mono leading-relaxed overflow-x-auto">
                          <code className="text-foreground">{quickstart.JavaScript}</code>
                        </pre>
                      </div>
                    </div>

                    <Button variant="outline" size="sm" className="w-full" onClick={() => window.open("/docs#quickstart", "_blank")}>
                      <ExternalLink className="w-3 h-3 mr-1.5" />
                      View Documentation
                    </Button>
                  </CardContent>
                </Card>

                {/* 2. Payment Links (No code) - Simplified */}
                <Card className="border border-border rounded-[14px] transition-all duration-150 hover:border-border/80 hover:shadow-[0_4px_12px_rgba(16,24,40,0.06)]">
                  <CardHeader className="pb-4">
                    <CardTitle className="text-lg font-semibold mb-2">Payment Links</CardTitle>
                    <CardDescription className="text-sm">
                      No code - Create shareable payment links directly from the dashboard.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <p className="text-sm text-muted-foreground">
                      Generate payment links without writing any code. Share via email, SMS, or embed in your website.
                    </p>
                    <Button 
                      onClick={() => window.location.href = "/dashboard/payment-links"}
                      className="w-full h-10 font-medium rounded-[10px]"
                    >
                      Create Payment Link
                    </Button>
                  </CardContent>
                </Card>
              </div>

              {/* Visual Divider */}
              <div className="border-t border-border my-8" />

              {/* Advanced Option */}
              <div className="mb-8">
                <Card className="border border-border rounded-[14px] transition-all duration-150 hover:border-border/80 hover:shadow-[0_4px_12px_rgba(16,24,40,0.06)]">
                  <CardHeader className="pb-4">
                    <CardTitle className="text-lg font-semibold mb-2">SDK Integration</CardTitle>
                    <CardDescription className="text-sm">
                      Advanced - Full control with our Node.js or Python SDKs.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <p className="text-sm text-muted-foreground">
                      Best for custom checkout flows and advanced routing. For developers who need full control over the payment flow.
                    </p>
                    
                    <Tabs defaultValue="node" className="space-y-4">
                      <TabsList className="h-8">
                        <TabsTrigger value="node" className="text-xs px-3 py-1.5">Node.js</TabsTrigger>
                        <TabsTrigger value="python" className="text-xs px-3 py-1.5">Python</TabsTrigger>
                      </TabsList>
                      
                      <TabsContent value="node" className="space-y-3">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-medium text-muted-foreground">Set RAILOR_PAY_SECRET_KEY on your server</span>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-6 px-2 text-xs"
                              onClick={() => copyToClipboard(quickstart.JavaScript, "sdk-node")}
                            >
                              {copied === "sdk-node" ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                            </Button>
                          </div>
                          <div className="bg-[#f8fafc] border border-[#e4e7ec] rounded-[10px] p-3.5">
                            <pre className="text-[13px] font-mono leading-relaxed overflow-x-auto">
                              <code className="text-foreground">{`npm install ./railorpay-0.5.0.tgz\n\n${quickstart.JavaScript}`}</code>
                            </pre>
                          </div>
                        </div>
                      </TabsContent>
                      
                      <TabsContent value="python" className="space-y-3">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-medium text-muted-foreground"><a href="/sdk/railorpay-0.5.0-py3-none-any.whl" download>Download Python SDK ↓</a></span>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-6 px-2 text-xs"
                              onClick={() => copyToClipboard(quickstart.Python, "sdk-python")}
                            >
                              {copied === "sdk-python" ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                            </Button>
                          </div>
                          <div className="bg-[#f8fafc] border border-[#e4e7ec] rounded-[10px] p-3.5">
                            <pre className="text-[13px] font-mono leading-relaxed overflow-x-auto">
                              <code className="text-foreground">{`pip install ./railorpay-0.5.0-py3-none-any.whl\n\n${quickstart.Python}`}</code>
                            </pre>
                          </div>
                        </div>
                      </TabsContent>
                    </Tabs>
                    
                    <Button variant="outline" size="sm" className="w-full" onClick={() => window.open("/docs#sdks", "_blank")}>
                      <ExternalLink className="w-3 h-3 mr-1.5" />
                      View SDK Documentation
                    </Button>
                  </CardContent>
                </Card>
              </div>

              {/* Database Integrations Section */}
              <div className="pt-6 border-t border-border">
                <div className="mb-6">
                  <h2 className="text-xl font-semibold mb-2">Database Integrations</h2>
                  <p className="text-sm text-muted-foreground">
                    Copy and paste these templates to automatically save payment data to your database.
                  </p>
                </div>

                <Tabs defaultValue="supabase" className="space-y-4">
                  <TabsList className="h-9">
                    <TabsTrigger value="supabase" className="text-sm px-4">Supabase</TabsTrigger>
                    <TabsTrigger value="neon" className="text-sm px-4">Neon DB</TabsTrigger>
                  </TabsList>

                  <TabsContent value="supabase" className="space-y-4">
                    <Card className="border border-border rounded-[14px]">
                      <CardHeader>
                        <CardTitle className="text-base font-semibold">Supabase Integration</CardTitle>
                        <CardDescription className="text-sm">
                          Step 1: Copy the SQL schema and run it in your Supabase SQL Editor
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-medium text-muted-foreground">SQL Schema</span>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-6 px-2 text-xs"
                              onClick={() => copyToClipboard(`CREATE TABLE arcpay_payments...`, "supabase-sql")}
                            >
                              {copied === "supabase-sql" ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                            </Button>
                          </div>
                          <div className="bg-[#f8fafc] border border-[#e4e7ec] rounded-[10px] p-3.5">
                            <pre className="text-[13px] font-mono leading-relaxed overflow-x-auto">
                              <code className="text-foreground">{`-- Run this in Supabase SQL Editor
CREATE TABLE arcpay_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id TEXT UNIQUE NOT NULL,
  amount DECIMAL(18, 6) NOT NULL,
  currency TEXT NOT NULL,
  status TEXT NOT NULL,
  tx_hash TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);`}</code>
                            </pre>
                          </div>
                        </div>
                        <div>
                          <p className="text-sm font-medium mb-2">Step 2: Copy the Edge Function code</p>
                          <p className="text-xs text-muted-foreground mb-2">
                            Save to: <code className="bg-muted px-1.5 py-0.5 rounded text-xs">supabase/functions/arcpay-webhook/index.ts</code>
                          </p>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => window.open("/integrations/supabase-edge-function.ts", "_blank")}
                          >
                            <ExternalLink className="w-3 h-3 mr-1.5" />
                            View Full Template
                          </Button>
                        </div>
                        <div>
                          <p className="text-sm font-medium mb-2">Step 3: Set webhook secret</p>
                          <div className="flex items-center gap-2">
                            <code className="bg-[#f8fafc] border border-[#e4e7ec] px-2.5 py-1.5 rounded text-xs flex-1 font-mono">{webhookSecret}</code>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 w-8"
                              onClick={() => copyToClipboard(webhookSecret, "webhook-secret")}
                            >
                              {copied === "webhook-secret" ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </TabsContent>

                  <TabsContent value="neon" className="space-y-4">
                    <Card className="border border-border rounded-[14px]">
                      <CardHeader>
                        <CardTitle className="text-base font-semibold">Neon DB Integration</CardTitle>
                        <CardDescription className="text-sm">
                          Step 1: Copy the SQL schema and run it in your Neon SQL Editor
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-medium text-muted-foreground">SQL Schema</span>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-6 px-2 text-xs"
                              onClick={() => copyToClipboard(`CREATE TABLE arcpay_payments...`, "neon-sql")}
                            >
                              {copied === "neon-sql" ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                            </Button>
                          </div>
                          <div className="bg-[#f8fafc] border border-[#e4e7ec] rounded-[10px] p-3.5">
                            <pre className="text-[13px] font-mono leading-relaxed overflow-x-auto">
                              <code className="text-foreground">{`-- Run this in Neon SQL Editor
CREATE TABLE arcpay_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id TEXT UNIQUE NOT NULL,
  amount DECIMAL(18, 6) NOT NULL,
  currency TEXT NOT NULL,
  status TEXT NOT NULL,
  tx_hash TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);`}</code>
                            </pre>
                          </div>
                        </div>
                        <div>
                          <p className="text-sm font-medium mb-2">Step 2: Copy the handler code</p>
                          <p className="text-xs text-muted-foreground mb-2">
                            Add to your Next.js or Express API route
                          </p>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => window.open("/integrations/neon-handler.ts", "_blank")}
                          >
                            <ExternalLink className="w-3 h-3 mr-1.5" />
                            View Full Template
                          </Button>
                        </div>
                        <div>
                          <p className="text-sm font-medium mb-2">Step 3: Set webhook secret</p>
                          <div className="flex items-center gap-2">
                            <code className="bg-[#f8fafc] border border-[#e4e7ec] px-2.5 py-1.5 rounded text-xs flex-1 font-mono">{webhookSecret}</code>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 w-8"
                              onClick={() => copyToClipboard(webhookSecret, "webhook-secret-neon")}
                            >
                              {copied === "webhook-secret-neon" ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </TabsContent>
                </Tabs>

                <Card className="border border-border rounded-[14px] mt-6">
                  <CardHeader>
                    <CardTitle className="text-base font-semibold">Webhook Setup</CardTitle>
                    <CardDescription className="text-sm">
                      Add this URL to your webhook subscriptions in the Webhooks page
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center gap-2">
                      <code className="bg-[#f8fafc] border border-[#e4e7ec] px-2.5 py-1.5 rounded text-xs flex-1 font-mono">{webhookUrl}</code>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 w-8"
                        onClick={() => copyToClipboard(webhookUrl, "webhook-url")}
                      >
                        {copied === "webhook-url" ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      </Button>
                    </div>
                    <p className="text-xs text-muted-foreground mt-2">
                      Supported events: payment.intent.completed, invoice.paid, payout.completed
                    </p>
                  </CardContent>
                </Card>
              </div>
            </div>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
