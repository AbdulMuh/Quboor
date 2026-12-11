import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { Bell } from "lucide-react";
import {
  getGetCreatorSessionQueryKey,
  getListNotificationsQueryKey,
  useGetCreatorSession,
  useListNotifications,
  useMarkNotificationsRead,
  type NotificationItem,
} from "@workspace/api-client-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { NOTIFICATION_POLL_MS, activityKey, describeNotification } from "@/lib/notifications";

/**
 * Header bell for signed-in families. Polls while the app is open and shows a
 * quiet toast when someone makes dua for one of their pages. In-app only:
 * no push notifications (out of scope), so the family phone keeps the app open.
 */
export function NotificationBell() {
  const session = useGetCreatorSession({ query: { queryKey: getGetCreatorSessionQueryKey() } });
  const authed = !!session.data?.authenticated;
  const feed = useListNotifications({
    query: {
      queryKey: getListNotificationsQueryKey(),
      enabled: authed,
      refetchInterval: authed ? NOTIFICATION_POLL_MS : false,
    },
  });
  const markRead = useMarkNotificationsRead();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const seen = useRef<Set<string> | null>(null);

  // Toast only for activity that arrives after the first load.
  useEffect(() => {
    const items = feed.data?.items;
    if (!items) return;
    const keys = items.map(activityKey);
    if (seen.current === null) {
      seen.current = new Set(keys);
      return;
    }
    const fresh = items.filter((n) => !n.read && !seen.current!.has(activityKey(n)));
    keys.forEach((k) => seen.current!.add(k));
    if (fresh.length === 0) return;
    const { title, detail } = describeNotification(fresh[0]);
    toast({
      title: fresh.length > 1 ? `${title}, and ${fresh.length - 1} more` : title,
      description: detail,
    });
  }, [feed.data, toast]);

  // Signing out (or in as someone else) starts a fresh baseline.
  useEffect(() => {
    if (!authed) seen.current = null;
  }, [authed]);

  if (!authed) return null;

  const unread = feed.data?.unreadCount ?? 0;
  const items = feed.data?.items ?? [];

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next && unread > 0) {
      markRead.mutate(
        { data: {} },
        { onSuccess: () => qc.invalidateQueries({ queryKey: getListNotificationsQueryKey() }) },
      );
    }
  };

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <button
          className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          aria-label={unread > 0 ? `${unread} new dua notifications` : "Dua notifications"}
          data-testid="button-notifications"
        >
          <Bell className="h-[18px] w-[18px]" />
          {unread > 0 && (
            <span
              className="absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-accent px-1 text-[10px] font-semibold text-accent-foreground"
              data-testid="badge-notifications-unread"
            >
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(22rem,calc(100vw-2rem))] rounded-2xl p-0">
        <div className="border-b border-border px-4 py-3">
          <p className="font-display text-lg text-primary">Duas for your loved ones</p>
        </div>
        <NotificationList items={items.slice(0, 8)} compact onNavigate={() => setOpen(false)} />
        <Link
          href="/my-memorials"
          onClick={() => setOpen(false)}
          className="block border-t border-border px-4 py-3 text-center text-sm text-muted-foreground hover:text-foreground"
          data-testid="link-notifications-all"
        >
          Go to My memorials
        </Link>
      </PopoverContent>
    </Popover>
  );
}

export function NotificationList({
  items,
  compact,
  onNavigate,
}: {
  items: NotificationItem[];
  compact?: boolean;
  onNavigate?: () => void;
}) {
  if (items.length === 0) {
    return (
      <p className={cn("text-sm text-muted-foreground", compact ? "px-4 py-6 text-center" : "py-2")} data-testid="text-notifications-empty">
        When someone makes dua for your loved one, you'll see it here.
      </p>
    );
  }
  return (
    <ul className={cn(compact ? "max-h-80 divide-y divide-border overflow-y-auto" : "space-y-3")} data-testid="list-notifications">
      {items.map((n) => {
        const { title, detail } = describeNotification(n);
        return (
          <li key={n.id}>
            <Link
              href={`/memorial/${n.memorialId}`}
              onClick={onNavigate}
              className={cn(
                "flex items-start gap-3 transition-colors hover:bg-secondary/40",
                compact ? "px-4 py-3" : "rounded-2xl border border-border bg-card px-5 py-4",
              )}
              data-testid={`row-notification-${n.id}`}
            >
              <span
                className={cn("mt-2 h-2 w-2 shrink-0 rounded-full", n.read ? "bg-transparent" : "bg-accent")}
                aria-hidden="true"
              />
              <span className="min-w-0">
                <span className={cn("block", compact ? "text-sm" : "font-display text-lg")}>{title}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{detail}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
