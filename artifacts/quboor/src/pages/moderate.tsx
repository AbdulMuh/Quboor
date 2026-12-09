import { useEffect, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, Check, LogOut, ShieldCheck } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetReviewerSession,
  getGetReviewerSessionQueryKey,
  useSignInReviewer,
  useSignOutReviewer,
  useListModerationQueue,
  getListModerationQueueQueryKey,
  useReviewMemorial,
  getGetCommunityStatsQueryKey,
  getListPublishedMemorialsQueryKey,
  type ListModerationQueueStatus,
} from "@workspace/api-client-react";
import { Portrait } from "@/components/portrait";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { lifespan } from "@/lib/quboor";
import { cn } from "@/lib/utils";

const FILTERS: { v: ListModerationQueueStatus; l: string }[] = [
  { v: "pending", l: "Pending" },
  { v: "changes_requested", l: "Changes requested" },
  { v: "published", l: "Published" },
  { v: "all", l: "All" },
];
const CHECKS = [
  "Photo is appropriate and shows a person",
  "Name and dates look genuine",
  "Cause links go to real, safe organisations",
  "Wording is respectful",
];

function ReviewerSignInPanel() {
  const qc = useQueryClient();
  const signIn = useSignInReviewer();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [accessCode, setAccessCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) return setError("Please enter your name.");
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("That email doesn't look quite right.");
    if (!accessCode.trim()) return setError("Please enter the reviewer access code.");

    signIn.mutate(
      { data: { name: name.trim(), email: email.trim(), accessCode: accessCode.trim() } },
      {
        onSuccess: (s) => {
          qc.setQueryData(getGetReviewerSessionQueryKey(), s);
          qc.invalidateQueries({ queryKey: getListModerationQueueQueryKey() });
        },
        onError: (err) => {
          const msg =
            err && typeof err === "object" && "data" in err && err.data && typeof err.data === "object" && "error" in err.data
              ? String((err.data as { error?: string }).error)
              : "We couldn't sign you in. Please check the access code and try again.";
          setError(msg);
        },
      },
    );
  };

  return (
    <div className="mx-auto max-w-6xl px-5 py-16">
      <div className="mx-auto max-w-md rounded-3xl border border-border bg-card p-8 md:p-10">
        <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.3em] text-muted-foreground">
          <ShieldCheck className="h-3.5 w-3.5 text-accent" />
          <span>Reviewer access</span>
        </div>
        <h1 className="mt-3 font-display text-3xl text-primary md:text-4xl">Sign in to review</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Reviewers check each memorial before it goes live so every page stays genuine, safe, and respectful.
        </p>

        <form onSubmit={submit} className="mt-8 space-y-5">
          <div className="space-y-2">
            <Label htmlFor="rev-name">Reviewer name</Label>
            <Input
              id="rev-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Aisha Rahman"
              className="h-12 rounded-xl bg-background"
              data-testid="input-reviewer-name"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="rev-email">Reviewer email</Label>
            <Input
              id="rev-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="reviewer@quboor.org"
              className="h-12 rounded-xl bg-background"
              data-testid="input-reviewer-email"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="rev-code">Access code</Label>
            <Input
              id="rev-code"
              type="password"
              value={accessCode}
              onChange={(e) => setAccessCode(e.target.value)}
              placeholder="Enter reviewer code"
              className="h-12 rounded-xl bg-background"
              data-testid="input-reviewer-code"
            />
            <p className="text-xs text-muted-foreground">
              Prototype reviewer code: <span className="font-mono text-foreground">quboor-review</span>
            </p>
          </div>
          {error && (
            <p className="text-sm text-destructive" data-testid="text-reviewer-error">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={signIn.isPending}
            data-testid="button-reviewer-signin"
            className="h-12 w-full rounded-full bg-primary text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {signIn.isPending ? "Signing in…" : "Sign in as reviewer"}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function Moderate() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const reviewerSession = useGetReviewerSession({
    query: { queryKey: getGetReviewerSessionQueryKey() },
  });
  const signOutReviewer = useSignOutReviewer();

  const isReviewer = Boolean(reviewerSession.data?.authenticated);
  const [status, setStatus] = useState<ListModerationQueueStatus>("pending");
  const params = { status };
  const queue = useListModerationQueue(params, {
    query: {
      enabled: isReviewer,
      queryKey: getListModerationQueueQueryKey(params),
    },
  });
  const review = useReviewMemorial();
  const [selId, setSelId] = useState<number | null>(null);
  const [checks, setChecks] = useState<boolean[]>([false, false, false, false]);
  const [note, setNote] = useState("");
  const [mode, setMode] = useState<"idle" | "changes">("idle");

  const items = queue.data ?? [];
  const sel = items.find((m) => m.id === selId) ?? items[0];

  useEffect(() => {
    setChecks([false, false, false, false]);
    setNote("");
    setMode("idle");
  }, [sel?.id]);

  if (reviewerSession.isLoading) {
    return (
      <div className="mx-auto max-w-6xl px-5 py-16">
        <Skeleton className="mx-auto h-96 max-w-md rounded-3xl bg-muted" />
      </div>
    );
  }

  if (!isReviewer) {
    return <ReviewerSignInPanel />;
  }

  const handleSignOut = () => {
    signOutReviewer.mutate(undefined, {
      onSuccess: (s) => {
        qc.setQueryData(getGetReviewerSessionQueryKey(), s);
        qc.removeQueries({ queryKey: getListModerationQueueQueryKey() });
        toast({ title: "Signed out of reviewer account" });
      },
    });
  };

  const decide = (decision: "approve" | "request_changes") => {
    if (!sel) return;
    review.mutate(
      { id: sel.id, data: { decision, reviewNote: decision === "request_changes" ? note.trim() : null } },
      {
        onSuccess: () => {
          toast({ title: decision === "approve" ? `${sel.fullName} is now live` : "Note sent to the family" });
          setSelId(null);
          qc.invalidateQueries({ queryKey: getListModerationQueueQueryKey() });
          qc.invalidateQueries({ queryKey: getGetCommunityStatsQueryKey() });
          qc.invalidateQueries({ queryKey: getListPublishedMemorialsQueryKey() });
        },
        onError: () => toast({ title: "Couldn't save the decision", description: "Please try again." }),
      },
    );
  };

  return (
    <div className="mx-auto max-w-6xl px-5 py-12">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="star-rule w-40 text-[11px] uppercase tracking-[0.3em]">Stewardship</p>
          <h1 className="mt-3 font-display text-4xl text-primary md:text-5xl">Review queue</h1>
        </div>
        <div className="flex items-center gap-3 self-start rounded-full border border-border bg-card px-4 py-2 text-sm sm:self-auto">
          <ShieldCheck className="h-4 w-4 text-accent" />
          <span className="text-muted-foreground">
            {reviewerSession.data?.name} <span className="hidden md:inline">({reviewerSession.data?.email})</span>
          </span>
          <button
            onClick={handleSignOut}
            disabled={signOutReviewer.isPending}
            data-testid="button-reviewer-signout"
            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button key={f.v} onClick={() => { setStatus(f.v); setSelId(null); }} data-testid={`button-filter-${f.v}`}
            className={cn("rounded-full px-4 py-2 text-sm transition-colors", status === f.v ? "bg-primary text-primary-foreground" : "border border-border hover:bg-muted")}>
            {f.l}
          </button>
        ))}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[320px_1fr]">
        <div className="space-y-2">
          {queue.isLoading ? (
            [0, 1, 2].map((i) => <Skeleton key={i} className="h-20 w-full rounded-2xl bg-muted" />)
          ) : queue.isError ? (
            <div className="rounded-2xl border border-border p-6 text-sm">Couldn't load the queue. <button className="underline" onClick={() => queue.refetch()} data-testid="button-retry-queue">Retry</button></div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center rounded-3xl border border-dashed border-accent/50 px-6 py-14 text-center">
              <div className="arch h-20 w-16 border border-accent/50" />
              <p className="mt-4 font-display text-2xl text-primary">All is still</p>
              <p className="mt-1 text-sm text-muted-foreground">Nothing waiting here right now.</p>
            </div>
          ) : (
            items.map((m) => (
              <button key={m.id} onClick={() => setSelId(m.id)} data-testid={`row-queue-${m.id}`}
                className={cn("flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition-colors", sel?.id === m.id ? "border-accent bg-card" : "border-transparent hover:bg-card/60")}>
                <Portrait url={m.photoUrl} name={m.fullName} x={m.photoCropX} y={m.photoCropY} zoom={m.photoZoom} className="h-12 w-12 shrink-0 text-[8px]" />
                <div className="min-w-0">
                  <p className="truncate font-medium">{m.fullName || "Untitled"}</p>
                  <p className="truncate text-xs text-muted-foreground">by {m.creatorName} · {m.status.replace("_", " ")}</p>
                </div>
              </button>
            ))
          )}
        </div>

        <AnimatePresence mode="wait">
          {sel && (
            <motion.div key={sel.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }}
              className="rounded-3xl border border-border bg-card p-6 md:p-8" data-testid="panel-inspect">
              <div className="flex flex-col gap-6 md:flex-row">
                <div className="flex shrink-0 flex-col items-center gap-3">
                  <Portrait url={sel.photoUrl} name={sel.fullName} x={sel.photoCropX} y={sel.photoCropY} zoom={sel.photoZoom} className="h-40 w-40" />
                  {sel.photoUrl && <a href={sel.photoUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-muted-foreground underline" data-testid="link-original-photo">Open original photo</a>}
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="font-display text-3xl text-primary">{sel.fullName || "Untitled"}</h2>
                  <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
                    <div><dt className="text-muted-foreground">Years</dt><dd>{lifespan(sel) || "—"}</dd></div>
                    <div><dt className="text-muted-foreground">Pronoun</dt><dd>{sel.pronoun === "female" ? "Her" : "Him"}</dd></div>
                    <div><dt className="text-muted-foreground">Relationship</dt><dd>{sel.relationship || "—"}</dd></div>
                    <div><dt className="text-muted-foreground">Creator</dt><dd className="truncate">{sel.creatorName} · {sel.creatorEmail}</dd></div>
                  </dl>
                  <p className="mt-5 text-sm text-muted-foreground">Tribute</p>
                  <p className="font-display text-xl italic">{sel.tribute ? `“${sel.tribute}”` : "No tribute"}</p>
                  <p className="mt-5 text-sm text-muted-foreground">Causes</p>
                  {sel.causes.length ? (
                    <ul className="mt-1 space-y-1">
                      {sel.causes.map((c, i) => (
                        <li key={i}><a href={c.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm hover:text-primary" data-testid={`link-review-cause-${i}`}>{c.name} <span className="text-muted-foreground">({c.url})</span><ArrowUpRight className="h-3 w-3" /></a></li>
                      ))}
                    </ul>
                  ) : <p className="text-sm">None</p>}
                  {sel.reviewNote && <p className="mt-5 rounded-xl bg-secondary/60 px-3 py-2 text-sm">Previous note: {sel.reviewNote}</p>}
                </div>
              </div>

              <div className="mt-8 border-t border-border pt-6">
                <p className="text-[11px] uppercase tracking-[0.3em] text-muted-foreground">Checklist</p>
                <ul className="mt-3 space-y-2">
                  {CHECKS.map((c, i) => (
                    <li key={c}>
                      <button onClick={() => setChecks((p) => p.map((v, j) => (j === i ? !v : v)))} data-testid={`check-${i}`} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-muted/60">
                        <span className={cn("grid h-5 w-5 place-items-center rounded-md border transition-colors", checks[i] ? "border-primary bg-primary text-primary-foreground" : "border-input")}>{checks[i] && <Check className="h-3.5 w-3.5" />}</span>
                        <span className="text-sm">{c}</span>
                      </button>
                    </li>
                  ))}
                </ul>

                {mode === "changes" ? (
                  <div className="mt-6">
                    <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Gently explain what needs to change — the family will see this." className="min-h-24 rounded-2xl" data-testid="input-review-note" />
                    <div className="mt-3 flex gap-2">
                      <button onClick={() => setMode("idle")} className="rounded-full px-4 py-2.5 text-sm text-muted-foreground" data-testid="button-cancel-changes">Cancel</button>
                      <button onClick={() => decide("request_changes")} disabled={!note.trim() || review.isPending} className="rounded-full bg-secondary-foreground px-5 py-2.5 text-sm text-secondary disabled:opacity-50" data-testid="button-send-changes">Send note to family</button>
                    </div>
                  </div>
                ) : sel.status !== "published" ? (
                  <div className="mt-6 flex flex-wrap gap-2">
                    <button onClick={() => decide("approve")} disabled={!checks.every(Boolean) || review.isPending} className="rounded-full bg-primary px-6 py-2.5 text-sm text-primary-foreground disabled:opacity-40" data-testid="button-approve">
                      {review.isPending ? "Saving…" : "Approve & publish"}
                    </button>
                    <button onClick={() => setMode("changes")} className="rounded-full border border-border px-5 py-2.5 text-sm hover:bg-muted" data-testid="button-request-changes">Request changes</button>
                    {!checks.every(Boolean) && <p className="w-full text-xs text-muted-foreground">Tick every item to approve.</p>}
                  </div>
                ) : (
                  <div className="mt-6 flex gap-2">
                    <span className="rounded-full bg-primary/10 px-4 py-2 text-sm text-primary">Live</span>
                    <button onClick={() => setMode("changes")} className="rounded-full border border-border px-5 py-2.5 text-sm hover:bg-muted" data-testid="button-request-changes">Request changes</button>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
