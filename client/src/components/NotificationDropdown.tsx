import { useState } from "react";
import { Link } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCheck,
  CheckCircle2,
  Info,
  Loader2,
  ShieldAlert,
  Trash2,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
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

const tone = {
  success: { Icon: CheckCircle2, className: "text-emerald-700 bg-emerald-50" },
  warning: { Icon: AlertTriangle, className: "text-amber-700 bg-amber-50" },
  error: { Icon: XCircle, className: "text-red-700 bg-red-50" },
  info: { Icon: Info, className: "text-stone-600 bg-stone-100" },
} as const;

function toneFor(type: Notification["type"]) {
  return tone[type ?? "info"] ?? tone.info;
}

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

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={label} data-testid="notification-bell">
          <Bell className="h-5 w-5" />
          {badgeCount > 0 && (
            <span
              className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#ac381a] text-white text-[10px] font-semibold grid place-items-center ring-2 ring-white"
              aria-hidden="true"
            >
              {badgeCount > 9 ? "9+" : badgeCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[360px] max-w-[calc(100vw-24px)] p-0 overflow-hidden" align="end">
        <div className="flex items-center justify-between px-4 py-3 border-b">
          <h3 className="font-semibold text-sm">Notifications</h3>
          <div className="flex items-center gap-1">
            {unreadCount > 0 && (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={() => markAllRead.mutate()}
                disabled={markAllRead.isPending}
                data-testid="mark-all-read"
              >
                {markAllRead.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <><CheckCheck className="h-3 w-3 mr-1" />Mark all read</>}
              </Button>
            )}
            {notifications.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs text-muted-foreground"
                onClick={() => clearAll.mutate()}
                disabled={clearAll.isPending}
                data-testid="clear-all"
              >
                {clearAll.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <><Trash2 className="h-3 w-3 mr-1" />Clear</>}
              </Button>
            )}
          </div>
        </div>

        <ScrollArea className="max-h-[420px]">
          {todos.length > 0 && (
            <section aria-label="Setup steps" className="border-b bg-[#faf9f7]">
              <p className="px-4 pt-3 text-[11px] font-semibold uppercase tracking-[.1em] text-[#ac381a]">To do</p>
              <ul className="py-1">
                {todos.map((todo) => {
                  const Icon = todo.tone === "danger" ? ShieldAlert : AlertTriangle;
                  return (
                    <li key={todo.id} className="flex gap-3 px-4 py-2.5">
                      <span className={`mt-0.5 grid h-7 w-7 flex-none place-items-center rounded-full ${todo.tone === "danger" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700"}`}>
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">{todo.title}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">{todo.detail}</p>
                        <Link
                          href={todo.action.href}
                          onClick={() => setOpen(false)}
                          className="mt-1.5 inline-flex text-xs font-semibold text-[#5a0124] hover:underline"
                        >
                          {todo.action.label} →
                        </Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {isLoading ? (
            <div className="flex items-center justify-center p-8">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-8 text-center">
              <span className="mb-3 grid h-11 w-11 place-items-center rounded-full bg-muted">
                <Bell className="h-5 w-5 text-muted-foreground" />
              </span>
              <p className="text-sm font-medium">{todos.length ? "No payment updates yet" : "You're all caught up"}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Confirmed and failed payments show up here, so you don't have to keep checking.
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {notifications.map((n) => {
                const { Icon, className } = toneFor(n.type);
                return (
                  <li
                    key={n.id}
                    className={`flex gap-3 px-4 py-3 transition-colors ${n.read ? "opacity-60" : "hover:bg-muted/50 cursor-pointer"}`}
                    onClick={() => !n.read && markRead.mutate(n.id)}
                  >
                    <span className={`mt-0.5 grid h-7 w-7 flex-none place-items-center rounded-full ${className}`}>
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium">{n.title}</p>
                        {!n.read && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 flex-shrink-0"
                            aria-label="Mark as read"
                            onClick={(e) => {
                              e.stopPropagation();
                              markRead.mutate(n.id);
                            }}
                            data-testid={`mark-read-${n.id}`}
                          >
                            <Check className="h-3 w-3" />
                          </Button>
                        )}
                      </div>
                      <p className="text-sm text-muted-foreground mt-0.5 break-words">{n.message}</p>
                      <p className="text-xs text-muted-foreground mt-1.5">
                        {formatDistanceToNow(new Date(n.createdAt), { addSuffix: true })}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
