import { useState } from "react";
import { Link } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Bell, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { RowsWait } from "@/components/desk/parts";
import { Track } from "@/components/rail/Track";
import { apiRequest } from "@/lib/queryClient";
import { formatDistanceToNow } from "date-fns";
import { useWorkspaceChecklist } from "@/hooks/useWorkspaceChecklist";

interface Notification {
  id: string;
  title: string;
  message: string;
  type: "info" | "warning" | "success" | "error" | null;
  read: boolean;
  createdAt: string;
}

const tones = { success: "ok", warning: "wait", error: "bad", info: "idle" } as const;

export function NotificationDropdown() {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  const { items: todos } = useWorkspaceChecklist();

  const { data: notifications = [], isLoading } = useQuery<Notification[]>({
    queryKey: ["/api/notifications"],
    enabled: open,
    refetchInterval: open ? 30000 : false,
  });

  const { data: unreadData } = useQuery<{ count: number }>({
    queryKey: ["/api/notifications/unread-count"],
    refetchInterval: 60000,
  });

  const unreadCount = unreadData?.count || 0;
  const badgeCount = unreadCount + todos.length;

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
    queryClient.invalidateQueries({ queryKey: ["/api/notifications/unread-count"] });
  };

  const markAllRead = useMutation({
    mutationFn: async () => (await apiRequest("POST", "/api/notifications/mark-all-read", {})).json(),
    onSuccess: refresh,
  });
  const clearAll = useMutation({
    mutationFn: async () => (await apiRequest("DELETE", "/api/notifications/clear", {})).json(),
    onSuccess: refresh,
  });
  const markRead = useMutation({
    mutationFn: async (id: string) => (await apiRequest("POST", `/api/notifications/${id}/read`, {})).json(),
    onSuccess: refresh,
  });

  const label = badgeCount > 0 ? `Notifications, ${badgeCount} need attention` : "Notifications";

  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild>
      <button type="button" className="desk-icon bell" aria-label={label} data-testid="notification-bell"><Bell/>{badgeCount > 0 && <span aria-hidden="true">{badgeCount > 9 ? "9+" : badgeCount}</span>}</button>
    </PopoverTrigger>
    <PopoverContent className="notes p-0" align="end" sideOffset={10}>
      <div className="notes-head">
        <h3>Notifications</h3>
        <div className="flex">
          {unreadCount > 0 && <Button variant="ghost" size="sm" onClick={() => markAllRead.mutate()} disabled={markAllRead.isPending} data-testid="mark-all-read">{markAllRead.isPending ? "Marking…" : "Mark all read"}</Button>}
          {notifications.length > 0 && <Button variant="ghost" size="sm" onClick={() => clearAll.mutate()} disabled={clearAll.isPending} data-testid="clear-all">{clearAll.isPending ? "Clearing…" : "Clear"}</Button>}
        </div>
      </div>
      <div className="notes-list">
        {todos.length > 0 && <section aria-label="Setup steps">
          <h4>To do</h4>
          <ul>{todos.map(todo => <li key={todo.id} data-tone={todo.tone === "danger" ? "bad" : "wait"}>
            <div><b>{todo.title}</b><p>{todo.detail}</p><Link href={todo.action.href} onClick={() => setOpen(false)}>{todo.action.label}</Link></div>
          </li>)}</ul>
        </section>}
        {isLoading ? <RowsWait rows={3}/> : notifications.length === 0
          ? <div className="notes-none"><Track count={9}/><b>{todos.length ? "No payment updates yet" : "You're all caught up"}</b>Confirmed and failed payments show up here, so you don't have to keep checking.</div>
          : <section aria-label="Payment updates">
              {todos.length > 0 && <h4>Updates</h4>}
              <ul>{notifications.map(n => <li key={n.id} data-tone={tones[n.type ?? "info"] ?? "idle"} data-read={n.read} onClick={() => !n.read && markRead.mutate(n.id)}>
                <div><b>{n.title}</b><p>{n.message}</p><time dateTime={n.createdAt}>{formatDistanceToNow(new Date(n.createdAt), { addSuffix: true })}</time></div>
                {!n.read && <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Mark as read" onClick={event => { event.stopPropagation(); markRead.mutate(n.id); }} data-testid={`mark-read-${n.id}`}><Check/></Button>}
              </li>)}</ul>
            </section>}
      </div>
    </PopoverContent>
  </Popover>;
}
