import { useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Plus, Send, Trash2, Webhook } from "lucide-react";
import type { WebhookEvent, WebhookSubscription } from "@shared/schema";
import { Page } from "@/components/desk/Page";
import { ProjectPick } from "@/components/desk/ProjectPick";
import { Scene } from "@/components/desk/Scene";
import { Blank, CodeBox, CopyLine, Failed, Pane, RowsWait, Status } from "@/components/desk/parts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useProjects } from "@/hooks/useProjects";
import { useToast } from "@/hooks/use-toast";
import { problemOf } from "@/lib/problem";
import { apiRequest } from "@/lib/queryClient";

const eventGroups = [
  { name: "Payments", events: ["payment.succeeded", "payment.failed", "payment.refunded", "payment.intent.created", "payment.intent.completed", "payment.intent.failed", "refund.processed"] },
  { name: "Invoices", events: ["invoice.paid", "invoice.failed"] },
  { name: "Subscriptions", events: ["subscription.created", "subscription.charged", "subscription.billed", "subscription.failed", "subscription.canceled"] },
];
const usual = ["payment.succeeded", "payment.failed"];

const handlerCode = `import crypto from "node:crypto";

app.post("/webhooks/railor-pay", express.raw({ type: "application/json" }), async (req, res) => {
  const expected = crypto
    .createHmac("sha256", process.env.RAILOR_PAY_WEBHOOK_SECRET)
    .update(req.body)
    .digest();
  const received = Buffer.from(req.get("x-arc-signature") ?? "", "hex");

  if (received.length !== expected.length || !crypto.timingSafeEqual(received, expected)) {
    return res.sendStatus(401);
  }

  const event = JSON.parse(req.body);
  if (event.type === "payment.succeeded") {
    await markOrderPaid(event.data.id); // safe to run twice
  }
  res.sendStatus(200);
});`;
const payloadCode = `x-arc-signature: <hex HMAC-SHA256 of the raw body>
x-arc-event-type: payment.succeeded
x-arc-idempotency-key: <same on every retry>

{
  "type": "payment.succeeded",
  "data": {
    "id": "<payment id>",
    "amount": "99.00",
    "currency": "USDC",
    "status": "confirmed",
    "txHash": "0x…",
    "payerWallet": "0x…",
    "projectId": "<project id or null>",
    "isTest": false
  },
  "timestamp": "2026-01-01T00:00:00.000Z"
}`;

export default function DashboardWebhooks() {
  const { toast } = useToast();
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState("");
  const [selectedEvents, setSelectedEvents] = useState<string[]>([]);
  const [secret, setSecret] = useState("");
  const [projectId, setProjectId] = useState<string | null>(null);
  const { nameOf } = useProjects();

  const { data: subscriptions = [], isLoading, isError, refetch } = useQuery<WebhookSubscription[]>({
    queryKey: ["/api/webhooks/subscriptions"],
  });

  const { data: events = [], refetch: refetchEvents } = useQuery<WebhookEvent[]>({
    queryKey: ["/api/webhooks/events"],
  });

  const createMutation = useMutation({
    mutationFn: async (data: { url: string; events: string[]; projectId: string | null }) => {
      const response = await apiRequest("POST", "/api/webhooks/subscriptions", data);
      return await response.json() as { secret?: string };
    },
    onSuccess: (created) => {
      toast({
        title: "Webhook created",
        description: "Your webhook endpoint is ready.",
      });
      // The server returns the signing secret once, so the dialog stays open to show it.
      if (created.secret) setSecret(created.secret);
      else setCreateDialogOpen(false);
      setWebhookUrl("");
      setSelectedEvents([]);
      refetch();
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: problemOf(error, "The endpoint was not added."),
        variant: "destructive",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return await apiRequest("DELETE", `/api/webhooks/subscriptions/${id}`);
    },
    onSuccess: () => {
      toast({
        title: "Webhook deleted",
        description: "The webhook endpoint has been deleted.",
      });
      refetch();
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: problemOf(error, "The endpoint was not deleted."),
        variant: "destructive",
      });
    },
  });

  const testMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await apiRequest("POST", `/api/webhooks/subscriptions/${id}/test`, {});
      return await response.json() as { success: boolean; message: string };
    },
    onSuccess: ({ success, message }) => {
      toast({ title: success ? "Test delivered" : "Test not delivered", description: message, variant: success ? "default" : "destructive" });
      void refetchEvents();
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: problemOf(error, "The test was not sent."),
        variant: "destructive",
      });
    },
  });

  const handleCreateWebhook = (event: FormEvent) => {
    event.preventDefault();
    if (!webhookUrl || selectedEvents.length === 0) {
      toast({
        title: "Validation error",
        description: "Please provide a URL and select at least one event type.",
        variant: "destructive",
      });
      return;
    }

    try {
      new URL(webhookUrl);
    } catch {
      toast({
        title: "Invalid URL",
        description: "Please provide a valid URL (e.g., https://yourdomain.com/webhooks/railor-pay)",
        variant: "destructive",
      });
      return;
    }

    createMutation.mutate({
      url: webhookUrl,
      events: selectedEvents,
      projectId,
    });
  };

  const toggleEvent = (event: string) => {
    setSelectedEvents((prev) =>
      prev.includes(event) ? prev.filter((e) => e !== event) : [...prev, event]
    );
  };

  const toggleGroup = (group: string[]) => setSelectedEvents(prev => group.every(event => prev.includes(event)) ? prev.filter(event => !group.includes(event)) : Array.from(new Set([...prev, ...group])));
  const openCreate = () => { if (!selectedEvents.length) setSelectedEvents(usual); setCreateDialogOpen(true); };
  const close = () => { setCreateDialogOpen(false); setSecret(""); };

  return <Page title="Webhooks" actions={<Button onClick={openCreate}><Plus/>Add endpoint</Button>}>
    <Pane title={subscriptions.length ? "Endpoints" : undefined} flush>
      {isLoading ? <RowsWait rows={2}/>
        : isError ? <Failed retry={() => void refetch()}>Endpoints could not load.</Failed>
        : !subscriptions.length ? <Blank icon={Webhook} title="No endpoints yet" action={{ label: "Add endpoint", onClick: openCreate }}>Give us your server's address and it gets a signed request each time a payment goes through or fails.</Blank>
        : <div className="rows">{subscriptions.map(sub => <div key={sub.id} className="row hook">
          <div><code>{sub.url}</code><p>{sub.projectId && <><b>{nameOf(sub.projectId) ?? "Archived project"}</b> · </>}{sub.events.join(", ")}</p></div>
          <Status value={sub.active ? "active" : "inactive"}/>
          <Button variant="outline" size="sm" onClick={() => testMutation.mutate(sub.id)} disabled={testMutation.isPending}><Send/>{testMutation.isPending && testMutation.variables === sub.id ? "Sending…" : "Send test"}</Button>
          <button type="button" className="desk-icon" aria-label={`Delete ${sub.url}`} onClick={() => deleteMutation.mutate(sub.id)} disabled={deleteMutation.isPending}><Trash2/></button>
        </div>)}</div>}
    </Pane>

    <Pane title="Recent deliveries" flush>
      {!events.length ? <Blank title="Nothing sent yet">{subscriptions.length ? "Send a test, or wait for your next payment." : "Add an endpoint first."}</Blank>
        : <div className="sheet"><Table>
          <TableHeader><TableRow><TableHead>Event</TableHead><TableHead>Result</TableHead><TableHead>Tries</TableHead><TableHead className="text-right">Sent</TableHead></TableRow></TableHeader>
          <TableBody>{events.slice(0, 50).map(event => <TableRow key={event.id}>
            <TableCell><code className="!text-[var(--text)]">{event.eventType}</code></TableCell>
            <TableCell data-end="true"><Status value={event.status} tone={event.status === "delivered" ? "ok" : event.status === "failed" ? "bad" : "wait"}/></TableCell>
            <TableCell className="text-[var(--text-2)]">{event.attempts} {event.attempts === 1 ? "try" : "tries"}</TableCell>
            <TableCell data-end="true" className="text-right text-[var(--text-2)]">{new Date(event.createdAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</TableCell>
          </TableRow>)}</TableBody>
        </Table></div>}
    </Pane>

    <Scene art="lamps" at="60% 60%" className="relay" aria-label="How deliveries work">
      <h2>Reply with a 200 within 10 seconds.</h2>
      <p>If your server does not answer, we try up to 3 times. Events can repeat or arrive out of order, so make your handler safe to run twice.</p>
    </Scene>
    <Pane title="Check the signature" note="Do this before you trust a request. The secret is shown once, when you add an endpoint.">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4"><CodeBox title="Node.js with Express" code={handlerCode}/><CodeBox title="What we send" code={payloadCode}/></div>
    </Pane>

    <Dialog open={createDialogOpen} onOpenChange={open => open ? setCreateDialogOpen(true) : close()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{secret ? "Save your signing secret" : "Add an endpoint"}</DialogTitle>
          <DialogDescription>{secret ? "It is shown only once. Put it in RAILOR_PAY_WEBHOOK_SECRET on your server." : "We send a POST request to this address."}</DialogDescription>
        </DialogHeader>
        {secret ? <div className="form"><CopyLine text={secret} label="Copy secret"/><div className="dlg-foot"><Button type="button" onClick={close}>I saved it</Button></div></div>
          : <form className="form" onSubmit={handleCreateWebhook}>
            <label className="grid gap-2 text-[.9375rem] font-medium">Address on your server
              <Input id="webhook-url" className="font-mono" placeholder="https://yourdomain.com/webhooks/railor-pay" value={webhookUrl} onChange={event => setWebhookUrl(event.target.value)}/></label>
            <ProjectPick label="Send events from" value={projectId} onChange={setProjectId}/>
            <div className="grid gap-4">{eventGroups.map(group => <fieldset key={group.name} className="event-group">
              <legend>{group.name}<button type="button" className="pane-link" onClick={() => toggleGroup(group.events)}>{group.events.every(event => selectedEvents.includes(event)) ? "None" : "All"}</button></legend>
              <div>{group.events.map(event => <button type="button" key={event} aria-pressed={selectedEvents.includes(event)} onClick={() => toggleEvent(event)}>{event.replace(/^(payment|invoice|subscription)\./, "")}</button>)}</div>
            </fieldset>)}</div>
            <div className="dlg-foot">
              <Button type="button" variant="outline" onClick={close} disabled={createMutation.isPending}>Cancel</Button>
              <Button type="submit" disabled={createMutation.isPending || !webhookUrl || !selectedEvents.length}>{createMutation.isPending ? "Adding…" : "Add endpoint"}</Button>
            </div>
          </form>}
      </DialogContent>
    </Dialog>
  </Page>;
}
