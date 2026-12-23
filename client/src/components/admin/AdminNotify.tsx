import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { Page } from "@/components/desk/Page";
import { Pane } from "@/components/desk/parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { useAdminList, type Merchant } from "./AdminLists";

const types = [["info", "Info", "open"], ["success", "Good news", "ok"], ["warning", "Warning", "wait"], ["error", "Problem", "bad"]] as const;

export function AdminNotify() {
  const { data: merchants = [] } = useAdminList<Merchant>("/api/admin/merchants");
  const { toast } = useToast();
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [type, setType] = useState<"info" | "warning" | "success" | "error">("info");
  const [selectedMerchantId, setSelectedMerchantId] = useState("all");

  const sendNotificationMutation = useMutation({
    mutationFn: async (data: {
      merchantId?: string;
      title: string;
      message: string;
      type: "info" | "warning" | "success" | "error";
    }) => {
      const response = await apiRequest("POST", "/api/admin/notifications/send", data);
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to send notification");
      }
      return await response.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Notification sent",
        description: selectedMerchantId !== "all"
          ? "Notification sent to selected merchant"
          : `Notification sent to ${data.count || 0} merchants`,
      });
      setTitle("");
      setMessage("");
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to send notification",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleSend = (event: FormEvent) => {
    event.preventDefault();

    if (!title.trim() || !message.trim()) {
      toast({
        title: "Validation error",
        description: "Title and message are required",
        variant: "destructive",
      });
      return;
    }

    sendNotificationMutation.mutate({
      merchantId: selectedMerchantId === "all" ? undefined : selectedMerchantId,
      title: title.trim(),
      message: message.trim(),
      type,
    });
  };

  const everyone = selectedMerchantId === "all";
  return <Page title="Notifications" width="narrow">
    <Pane title="New message" note="It appears under the bell in the merchant's dashboard.">
      <form className="form" onSubmit={handleSend}>
        <label className="grid gap-2 text-[.9375rem] font-medium" htmlFor="merchant">Who gets it
          <Select value={selectedMerchantId} onValueChange={setSelectedMerchantId}>
            <SelectTrigger id="merchant"><SelectValue/></SelectTrigger>
            <SelectContent><SelectItem value="all">All merchants</SelectItem>{merchants.map(merchant => <SelectItem key={merchant.id} value={merchant.id}>{merchant.name} ({merchant.id.slice(0, 8)})</SelectItem>)}</SelectContent>
          </Select></label>
        <fieldset><legend>Kind</legend><div className="chips" role="group" aria-label="Kind of message">{types.map(([id, name, tone]) => <button type="button" key={id} aria-pressed={type === id} onClick={() => setType(id)}><span className="lamp" data-tone={tone}>{name}</span></button>)}</div></fieldset>
        <label className="grid gap-2 text-[.9375rem] font-medium">Title<Input id="title" value={title} onChange={event => setTitle(event.target.value)}/></label>
        <label className="grid gap-2 text-[.9375rem] font-medium">Message<Textarea id="message" rows={4} value={message} onChange={event => setMessage(event.target.value)}/></label>
        <div><Button type="submit" disabled={sendNotificationMutation.isPending || !title.trim() || !message.trim()}>{sendNotificationMutation.isPending ? "Sending…" : everyone ? merchants.length > 1 ? `Send to all ${merchants.length} merchants` : "Send to all merchants" : "Send to one merchant"}</Button></div>
      </form>
    </Pane>
  </Page>;
}
