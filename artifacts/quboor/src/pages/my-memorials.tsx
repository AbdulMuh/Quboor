import { Link } from "wouter";
import { motion } from "framer-motion";
import { Copy, ExternalLink, PenLine, Plus, Trash2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetCreatorSession,
  useSignOutCreator,
  useListCreatorMemorials,
  getListCreatorMemorialsQueryKey,
  useGetCreatorSummary,
  useListNotifications,
  getListNotificationsQueryKey,
  getGetCreatorSummaryQueryKey,
  useDeleteMemorial,
  getGetCreatorSessionQueryKey,
  type Memorial,
} from "@workspace/api-client-react";
import { Portrait } from "@/components/portrait";
import { SignInPanel } from "@/components/sign-in-panel";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { fmt, lifespan, shareUrl } from "@/lib/quboor";
import { cn } from "@/lib/utils";
import { NotificationList } from "@/components/notification-bell";
import { NOTIFICATION_POLL_MS } from "@/lib/notifications";

const STATUS: Record<Memorial["status"], { label: string; cls: string }> = {
  draft: { label: "Draft", cls: "bg-muted text-muted-foreground" },
  pending: { label: "Awaiting review", cls: "bg-accent/15 text-[hsl(30_70%_32%)]" },
  changes_requested: { label: "Changes requested", cls: "bg-secondary text-secondary-foreground" },
  published: { label: "Live", cls: "bg-primary/10 text-primary" },
};

export default function MyMemorials() {
  const session = useGetCreatorSession();
  const authed = !!session.data?.authenticated;

  if (session.isLoading) {
    return <div className="mx-auto max-w-5xl px-5 py-16"><Skeleton className="h-12 w-72 bg-muted" /><Skeleton className="mt-8 h-40 w-full bg-muted" /></div>;
  }
  if (!authed) {
    return (
      <div className="mx-auto grid max-w-5xl gap-12 px-5 py-16 md:grid-cols-2 md:py-24">
        <div className="dusk arch hidden min-h-[420px] items-end p-10 text-[hsl(38_45%_92%)] md:flex">
          <p className="font-display text-3xl italic leading-snug">“When a person dies, their deeds end — except three…”</p>
        </div>
        <SignInPanel title="Return to your memorials" subtitle="Verify your phone with the demo code to see your pages and their dua activity." />
      </div>
    );
  }
  return <Dashboard name={session.data?.name ?? ""} />;
}

function Dashboard({ name }: { name: string }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const list = useListCreatorMemorials({ query: { queryKey: getListCreatorMemorialsQueryKey() } });
  const summary = useGetCreatorSummary({ query: { queryKey: getGetCreatorSummaryQueryKey() } });
  const notifications = useListNotifications({
    query: { queryKey: getListNotificationsQueryKey(), refetchInterval: NOTIFICATION_POLL_MS },
  });
  const signOut = useSignOutCreator();
  const del = useDeleteMemorial();

  const copy = async (id: number) => {
    try {
      await navigator.clipboard.writeText(shareUrl(id));
      toast({ title: "Link copied", description: "Share it with family and friends." });
    } catch {
      toast({ title: "Couldn't copy", description: shareUrl(id) });
    }
  };

  const remove = (id: number) =>
    del.mutate({ id }, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getListCreatorMemorialsQueryKey() });
        qc.invalidateQueries({ queryKey: getGetCreatorSummaryQueryKey() });
        toast({ title: "Draft removed" });
      },
    });

  const s = summary.data;
  const metrics = [
    { k: "Duas this week", v: s?.duasThisWeekAcrossPages, big: true },
    { k: "Duas all time", v: s?.totalDuasAcrossPages },
    { k: "Live pages", v: s?.publishedCount },
    { k: "In review", v: s?.pendingCount },
    { k: "Drafts", v: s?.draftCount },
  ];

  return (
    <div className="mx-auto max-w-5xl px-5 py-12 md:py-16">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">Assalamu alaikum,</p>
          <h1 className="font-display text-4xl text-primary md:text-5xl" data-testid="text-creator-name">{name}</h1>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => signOut.mutate(undefined, { onSuccess: (d) => { qc.setQueryData(getGetCreatorSessionQueryKey(), d); qc.invalidateQueries(); } })}
            data-testid="button-signout"
            className="rounded-full px-4 py-2.5 text-sm text-muted-foreground hover:text-foreground"
          >Sign out</button>
          <Link href="/create" data-testid="link-new-memorial" className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm text-primary-foreground"><Plus className="h-4 w-4" /> New memorial</Link>
        </div>
      </div>

      <div className="mt-10 grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-border bg-border md:grid-cols-5">
        {metrics.map((m) => (
          <div key={m.k} className={cn("bg-card p-5", m.big && "col-span-2 md:col-span-1 dusk text-[hsl(38_45%_92%)]")}>
            {summary.isLoading ? <Skeleton className="h-9 w-16 bg-muted" /> : <p className="font-display text-4xl" data-testid={`text-metric-${m.k.replace(/\s/g, "-").toLowerCase()}`}>{fmt(m.v)}</p>}
            <p className={cn("mt-1 text-xs", m.big ? "text-white/60" : "text-muted-foreground")}>{m.k}</p>
          </div>
        ))}
      </div>

      <section className="mt-12" data-testid="section-recent-duas">
        <p className="star-rule w-52 text-[11px] uppercase tracking-[0.3em]">Recent duas</p>
        <div className="mt-5">
          {notifications.isLoading ? (
            <Skeleton className="h-16 w-full rounded-2xl bg-muted" />
          ) : (
            <NotificationList items={(notifications.data?.items ?? []).slice(0, 6)} />
          )}
        </div>
      </section>

      {s && s.recentActivity.length > 0 && (
        <section className="mt-12">
          <p className="star-rule w-52 text-[11px] uppercase tracking-[0.3em]">This week's duas</p>
          <ul className="mt-5 space-y-3">
            {s.recentActivity.map((a) => (
              <li key={a.memorialId} className="flex items-baseline justify-between gap-4 border-b border-border/70 pb-3" data-testid={`row-digest-${a.memorialId}`}>
                <p className="font-display text-xl">
                  <span className="text-accent">{fmt(a.countThisWeek)}</span> {a.countThisWeek === 1 ? "person" : "people"} made dua for <span className="text-primary">{a.memorialName}</span> this week
                </p>
                <span className="shrink-0 text-xs text-muted-foreground">{fmt(a.totalCount)} total</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-14">
        <h2 className="font-display text-3xl text-primary">Your pages</h2>
        {list.isLoading ? (
          <div className="mt-6 space-y-4">{[0, 1].map((i) => <Skeleton key={i} className="h-28 w-full rounded-3xl bg-muted" />)}</div>
        ) : list.isError ? (
          <div className="mt-6 rounded-3xl border border-border bg-card p-8 text-center">
            <p>We couldn't load your pages.</p>
            <button onClick={() => list.refetch()} className="mt-4 rounded-full bg-primary px-5 py-2 text-sm text-primary-foreground" data-testid="button-retry-mine">Try again</button>
          </div>
        ) : !list.data?.length ? (
          <div className="mt-6 flex flex-col items-center rounded-3xl border border-dashed border-accent/50 px-6 py-16 text-center">
            <div className="arch h-24 w-20 border border-accent/50" />
            <p className="mt-5 font-display text-2xl text-primary">No pages yet</p>
            <p className="mt-2 max-w-sm text-muted-foreground">Begin a memorial whenever you are ready. Your progress saves as you go.</p>
            <Link href="/create" className="mt-6 rounded-full bg-primary px-6 py-2.5 text-sm text-primary-foreground" data-testid="link-empty-create-mine">Begin a memorial</Link>
          </div>
        ) : (
          <ul className="mt-6 space-y-4">
            {list.data.map((m, i) => (
              <motion.li key={m.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="rounded-3xl border border-border bg-card p-5" data-testid={`card-mine-${m.id}`}>
                <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                  <Portrait url={m.photoUrl} name={m.fullName || "Untitled"} x={m.photoCropX} y={m.photoCropY} zoom={m.photoZoom} className="h-16 w-16 shrink-0 text-[10px]" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-display text-2xl text-primary">{m.fullName || "Untitled memorial"}</p>
                      <span className={cn("rounded-full px-2.5 py-0.5 text-xs", STATUS[m.status].cls)} data-testid={`status-mine-${m.id}`}>{STATUS[m.status].label}</span>
                    </div>
                    <p className="text-sm text-muted-foreground">{lifespan(m) || "Dates not set"} · {fmt(m.duaCount)} duas · {fmt(m.duasThisWeek)} this week</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {m.status === "draft" && (
                      <>
                        <Link href={`/create/${m.id}`} className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm text-primary-foreground" data-testid={`link-resume-${m.id}`}><PenLine className="h-3.5 w-3.5" /> Resume editing</Link>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <button className="rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-destructive" data-testid={`button-delete-${m.id}`} aria-label="Delete draft"><Trash2 className="h-4 w-4" /></button>
                          </AlertDialogTrigger>
                          <AlertDialogContent className="rounded-3xl">
                            <AlertDialogHeader>
                              <AlertDialogTitle className="font-display text-2xl">Remove this draft?</AlertDialogTitle>
                              <AlertDialogDescription>The draft for {m.fullName || "this memorial"} will be deleted. This cannot be undone.</AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel className="rounded-full">Keep it</AlertDialogCancel>
                              <AlertDialogAction className="rounded-full bg-destructive text-destructive-foreground" onClick={() => remove(m.id)} data-testid={`button-confirm-delete-${m.id}`}>Delete draft</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </>
                    )}
                    {m.status === "pending" && <span className="rounded-full border border-border px-4 py-2 text-sm text-muted-foreground">Awaiting review</span>}
                    {m.status === "changes_requested" && (
                      <Link href={`/create/${m.id}?step=2`} className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm text-primary-foreground" data-testid={`link-resubmit-${m.id}`}><PenLine className="h-3.5 w-3.5" /> Edit & resubmit</Link>
                    )}
                    {m.status === "published" && (
                      <>
                        <Link href={`/create/${m.id}?step=4`} className="inline-flex items-center gap-1.5 rounded-full border border-border px-4 py-2 text-sm hover:bg-muted" data-testid={`link-edit-causes-${m.id}`}><PenLine className="h-3.5 w-3.5" /> Edit causes</Link>
                        <Link href={`/memorial/${m.id}`} className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm text-primary-foreground" data-testid={`link-view-${m.id}`}><ExternalLink className="h-3.5 w-3.5" /> View live page</Link>
                        <button onClick={() => copy(m.id)} className="inline-flex items-center gap-1.5 rounded-full border border-border px-4 py-2 text-sm hover:bg-muted" data-testid={`button-copy-${m.id}`}><Copy className="h-3.5 w-3.5" /> Copy share link</button>
                      </>
                    )}
                  </div>
                </div>
                {m.status === "changes_requested" && m.reviewNote && (
                  <div className="mt-4 rounded-2xl bg-secondary/60 px-4 py-3 text-sm text-secondary-foreground" data-testid={`text-review-note-${m.id}`}>
                    <span className="font-medium">A note from our reviewers: </span>{m.reviewNote}
                  </div>
                )}
              </motion.li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
