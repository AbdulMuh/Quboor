import { useEffect, useRef, useState, type ReactNode, type PointerEvent as RPointerEvent } from "react";
import { Link, useLocation, useParams, useSearch } from "wouter";
import { AnimatePresence, motion } from "framer-motion";
import { Check, HandHeart, ImagePlus, Monitor, Plus, Smartphone, X } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetCreatorSession,
  useCreateMemorialDraft,
  useUpdateMemorial,
  useGetMemorial,
  getGetMemorialQueryKey,
  usePublishMemorial,
  useRequestUploadUrl,
  getListCreatorMemorialsQueryKey,
  type Memorial,
  type MemorialUpdate,
  type MemorialCause,
} from "@workspace/api-client-react";
import { SignInPanel } from "@/components/sign-in-panel";
import { MemorialView } from "@/components/memorial-view";
import { SharePanel } from "@/components/share-panel";
import { formatJanazah } from "@/lib/quboor";
import { track } from "@/lib/track";
import { LaunchGoodCampaignSearch } from "@/components/launchgood-campaign-search";
import { Portrait } from "@/components/portrait";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const STEPS = ["Essentials", "About them", "A photo", "Causes", "Preview", "Publish"];
const LOCAL_DRAFT_KEY = "quboor.createDraft.v1";

interface Form {
  fullName: string;
  pronoun: "male" | "female";
  birthDate: string;
  birthYear: string;
  passingDate: string;
  passingYear: string;
  janazahAt: string;
  janazahLocationName: string;
  janazahMapUrl: string;
  extraJanazahNotes: string;
  relationship: string;
  tribute: string;
  photoUrl: string | null;
  photoCropX: number;
  photoCropY: number;
  photoZoom: number;
  causes: MemorialCause[];
  burialFundName: string;
  burialFundUrl: string;
}

const EMPTY: Form = {
  fullName: "", pronoun: "male", birthDate: "", birthYear: "", passingDate: "", passingYear: "",
  janazahAt: "", janazahLocationName: "", janazahMapUrl: "", extraJanazahNotes: "",
  relationship: "", tribute: "", photoUrl: null, photoCropX: 50, photoCropY: 50, photoZoom: 1, causes: [],
  burialFundName: "", burialFundUrl: "",
};

function readLocalDraft(): Form {
  try {
    const stored = localStorage.getItem(LOCAL_DRAFT_KEY);
    if (!stored) return EMPTY;
    const value = JSON.parse(stored) as Partial<Form>;
    return {
      ...EMPTY,
      ...value,
      causes: Array.isArray(value.causes) ? value.causes : [],
    };
  } catch {
    return EMPTY;
  }
}

function fromMemorial(m: Memorial): Form {
  return {
    fullName: m.fullName ?? "", pronoun: m.pronoun ?? "male",
    birthDate: m.birthDate?.slice(0, 10) ?? "", birthYear: m.birthYear ? String(m.birthYear) : "",
    passingDate: m.passingDate?.slice(0, 10) ?? "", passingYear: m.passingYear ? String(m.passingYear) : "",
    janazahAt: m.janazahAt ?? "", janazahLocationName: m.janazahLocationName ?? "",
    janazahMapUrl: m.janazahMapUrl ?? "", extraJanazahNotes: m.extraJanazahNotes ?? "",
    relationship: m.relationship ?? "", tribute: m.tribute ?? "", photoUrl: m.photoUrl,
    photoCropX: m.photoCropX ?? 50, photoCropY: m.photoCropY ?? 50, photoZoom: m.photoZoom ?? 1, causes: m.causes ?? [],
    burialFundName: m.burialFundName ?? "", burialFundUrl: m.burialFundUrl ?? "",
  };
}

function yr(date: string, year: string) {
  if (date) return new Date(date).getFullYear();
  const n = Number(year);
  return year && !Number.isNaN(n) ? n : null;
}

function toPayload(f: Form): MemorialUpdate {
  return {
    fullName: f.fullName.trim(), pronoun: f.pronoun,
    birthDate: f.birthDate || null, birthYear: yr(f.birthDate, f.birthYear),
    passingDate: f.passingDate || null, passingYear: yr(f.passingDate, f.passingYear),
    janazahAt: f.janazahAt || null,
    janazahLocationName: f.janazahLocationName.trim() || null,
    janazahMapUrl: f.janazahMapUrl.trim() ? normUrl(f.janazahMapUrl) : null,
    extraJanazahNotes: f.extraJanazahNotes.trim() || null,
    relationship: f.relationship.trim() || null, tribute: f.tribute.trim() || null,
    photoUrl: f.photoUrl, photoCropX: f.photoCropX, photoCropY: f.photoCropY, photoZoom: f.photoZoom,
    causes: f.causes.filter((c) => c.name.trim() && c.url.trim()).map((c) => ({ name: c.name.trim(), url: normUrl(c.url) })),
    burialFundUrl: f.burialFundUrl.trim() ? normUrl(f.burialFundUrl) : null,
    burialFundName: f.burialFundUrl.trim() ? f.burialFundName.trim() || null : null,
  };
}

function normUrl(u: string) {
  const t = u.trim();
  return !t || /^https?:\/\//i.test(t) ? t : `https://${t}`;
}

export default function CreatePage() {
  const params = useParams<{ id?: string }>();
  const id = params.id ? Number(params.id) : null;
  const search = useSearch();
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const { toast } = useToast();

  const session = useGetCreatorSession();
  const authed = !!session.data?.authenticated;
  const initialStep = Math.min(6, Math.max(1, Number(new URLSearchParams(search).get("step")) || 1));
  const [step, setStep] = useState(initialStep);
  const [dir, setDir] = useState(1);
  const [form, setForm] = useState<Form>(() => id ? EMPTY : readLocalDraft());
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error" | "blocked">("idle");
  const [publishError, setPublishError] = useState<string | null>(null);
  const [basicsAttempted, setBasicsAttempted] = useState(false);

  const memorial = useGetMemorial(id ?? 0, { query: { enabled: !!id && authed, queryKey: getGetMemorialQueryKey(id ?? 0) } });
  const createDraft = useCreateMemorialDraft();
  const update = useUpdateMemorial();
  const publish = usePublishMemorial();

  const initializedFor = useRef<number | null>(null);
  const draftId = useRef<number | null>(id);
  const previousRouteId = useRef<number | null>(id);
  const lastSaved = useRef<string>("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mutateRef = useRef(update.mutateAsync);
  mutateRef.current = update.mutateAsync;

  const started = useRef(false);
  useEffect(() => {
    if (!id && !started.current) {
      started.current = true;
      track("page_started");
    }
  }, [id]);

  useEffect(() => {
    if (previousRouteId.current !== id) {
      previousRouteId.current = id;
      draftId.current = id;
      if (!id) {
        initializedFor.current = null;
        lastSaved.current = "";
        setForm(readLocalDraft());
        setStep(1);
        setDir(1);
      }
    }
  }, [id]);

  useEffect(() => {
    if (memorial.data && id && initializedFor.current !== id) {
      initializedFor.current = id;
      const f = fromMemorial(memorial.data);
      setForm(f);
      lastSaved.current = JSON.stringify(toPayload(f));
    }
  }, [memorial.data, id]);

  useEffect(() => {
    if (!id) {
      try {
        localStorage.setItem(LOCAL_DRAFT_KEY, JSON.stringify(form));
      } catch {
        // Keep the in-memory form usable when browser storage is unavailable.
      }
    }
  }, [form, id]);

  const save = async (f: Form): Promise<boolean> => {
    if (!id) return false;
    // A live page must keep its name and janazah location: hold the save until both are filled in again.
    if (memorial.data?.status === "published" && (f.fullName.trim().length < 2 || !f.janazahLocationName.trim())) {
      setSaveState("blocked");
      return false;
    }
    const payload = toPayload(f);
    const key = JSON.stringify(payload);
    if (key === lastSaved.current) return true;
    setSaveState("saving");
    try {
      const m = await mutateRef.current({ id, data: payload });
      lastSaved.current = key;
      qc.setQueryData(getGetMemorialQueryKey(id), m);
      setSaveState("saved");
      return true;
    } catch {
      setSaveState("error");
      return false;
    }
  };
  const saveRef = useRef(save);
  saveRef.current = save;

  useEffect(() => {
    if (!id || initializedFor.current !== id) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => saveRef.current(form), 900);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [form, id]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((p) => ({ ...p, [k]: v }));

  const missingBasics = [
    form.fullName.trim().length < 2 && "their full name",
    !form.janazahLocationName.trim() && "janazah location",
  ].filter(Boolean) as string[];

  const go = async (n: number) => {
    if (step === 1 && n > step) {
      setBasicsAttempted(true);
      if (missingBasics.length > 0) return;
    }
    if (timer.current) clearTimeout(timer.current);
    await save(form);
    setDir(n > step ? 1 : -1);
    setStep(n);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const effectiveStep = step;
  const status = memorial.data?.status;
  const isLive = !!id && status === "published";

  // Live page: save now, then go back to it.
  const finishEditing = async () => {
    if (!id) return;
    setBasicsAttempted(true);
    if (missingBasics.length > 0) return;
    if (timer.current) clearTimeout(timer.current);
    if (await save(form)) navigate(`/memorial/${id}`);
  };
  const isPublishing = createDraft.isPending || update.isPending || publish.isPending;

  const publishPage = async () => {
    setPublishError(null);
    try {
      const payload = toPayload(form);
      let memorialId = id ?? draftId.current;
      if (!memorialId) {
        const created = await createDraft.mutateAsync({
          data: { fullName: payload.fullName, pronoun: form.pronoun, causes: payload.causes },
        });
        memorialId = created.id;
        draftId.current = memorialId;
      }

      await update.mutateAsync({ id: memorialId, data: payload });
      const live = await publish.mutateAsync({ id: memorialId });
      qc.setQueryData(getGetMemorialQueryKey(memorialId), live);
      qc.invalidateQueries({ queryKey: getListCreatorMemorialsQueryKey() });
      qc.invalidateQueries({ queryKey: getGetMemorialQueryKey(memorialId) });
      try {
        localStorage.removeItem(LOCAL_DRAFT_KEY);
      } catch {
        // Publishing does not depend on local browser storage.
      }
      navigate(`/create/${memorialId}?step=6`);
      setStep(6);
      setDir(1);
    } catch {
      setPublishError("We couldn't publish the page just now. Your details are still here—please try again.");
    }
  };

  if (session.isLoading || (id && authed && memorial.isLoading)) {
    return <div className="mx-auto max-w-5xl px-5 py-16"><Skeleton className="h-8 w-64 bg-muted" /><Skeleton className="mt-8 h-80 w-full rounded-3xl bg-muted" /></div>;
  }

  if (id && !authed) {
    return (
      <div className="mx-auto max-w-5xl px-5 py-16">
        <SignInPanel title="Sign in to continue" subtitle="Verify the phone number used when this memorial was created." />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-5 py-10 md:py-14">
      <div className="grid gap-10 md:grid-cols-[220px_1fr]">
        <aside>
          <p className="text-[11px] uppercase tracking-[0.3em] text-accent" data-testid="text-create-heading">{isLive ? "Edit memorial" : "Create a memorial"}</p>
          <ol className="mt-5 hidden space-y-1 md:block">
            {STEPS.map((s, i) => {
              const n = i + 1;
              const done = n < effectiveStep;
              const active = n === effectiveStep;
              return (
                <li key={s}>
                  <button disabled={n > effectiveStep && !isLive} onClick={() => go(n)} data-testid={`button-step-${n}`}
                    className={cn("flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left text-sm transition-colors", active ? "text-primary" : "text-muted-foreground", (n <= effectiveStep || isLive) && "hover:bg-muted/60")}>
                    <span className={cn("grid h-7 w-7 place-items-center rounded-full border text-xs transition-all", active ? "border-primary bg-primary text-primary-foreground" : done ? "border-accent bg-accent/15 text-[hsl(30_70%_32%)]" : "border-border")}>
                      {done ? <Check className="h-3.5 w-3.5" /> : n}
                    </span>
                    <span className={cn(active && "font-medium")}>{s}</span>
                  </button>
                </li>
              );
            })}
          </ol>
          <div className="mt-3 flex items-center gap-1 md:hidden">
            {STEPS.map((_, i) => <span key={i} className={cn("h-1 flex-1 rounded-full transition-colors", i < effectiveStep ? "bg-accent" : "bg-border")} />)}
          </div>
          <p className="mt-2 text-sm md:hidden">Step {effectiveStep} of {STEPS.length} · {STEPS[effectiveStep - 1]}</p>
          {id && authed && (
            <p className="mt-6 text-xs text-muted-foreground" data-testid="status-autosave">
              {saveState === "saving" ? "Saving…"
                : saveState === "saved" ? (isLive ? "Saved: the live page is updated" : "Draft saved")
                : saveState === "error" ? "Couldn't save — will retry"
                : saveState === "blocked" ? "Add their name and janazah location to save"
                : isLive ? "Changes save to the live page as you write" : "Saves as you write"}
            </p>
          )}
        </aside>

        <section className="min-w-0">
          {status === "changes_requested" && memorial.data?.reviewNote && effectiveStep < 6 && (
            <div className="mb-6 rounded-2xl bg-secondary/70 px-5 py-4 text-sm text-secondary-foreground" data-testid="text-create-review-note">
              <span className="font-medium">Our reviewers asked: </span>{memorial.data.reviewNote}
            </div>
          )}
          <AnimatePresence mode="wait" custom={dir}>
            <motion.div key={effectiveStep} custom={dir}
              initial={{ opacity: 0, x: dir * 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: dir * -24 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}>
              {effectiveStep === 1 && (
                <StepFrame title="Start with the essentials" sub="Add the name, janazah date and time, and location first. Everything else is optional.">
                  <div className="grid gap-5 sm:grid-cols-2">
                    <Field label="Full name · required" className="sm:col-span-2">
                      <Input value={form.fullName} onChange={(e) => set("fullName", e.target.value)} placeholder="Abdul Rahman Qureshi" autoComplete="off" className="h-12 rounded-xl bg-card text-lg" aria-required="true" data-testid="input-fullname" />
                    </Field>
                    <Field label="Janazah date and time (if known)">
                      <Input type="datetime-local" step={60} value={form.janazahAt} onChange={(e) => set("janazahAt", e.target.value)} className="h-12 rounded-xl bg-card" data-testid="input-janazah-at" />
                    </Field>
                    <Field label="Location · required">
                      <Input value={form.janazahLocationName} onChange={(e) => set("janazahLocationName", e.target.value)} placeholder="Masjid name or address" className="h-12 rounded-xl bg-card" aria-required="true" data-testid="input-janazah-location" />
                    </Field>
                  </div>
                  <BurialFundFields form={form} set={set} />
                  {basicsAttempted && missingBasics.length > 0 && (
                    <p className="mt-4 text-sm text-destructive" role="alert" data-testid="text-required-intake-error">
                      Add {missingBasics.join(", ")} before continuing.
                    </p>
                  )}
                </StepFrame>
              )}

              {effectiveStep === 2 && (
                <StepFrame title="About them" sub="These details are optional. You can share as much or as little as you like.">
                  <div className="grid gap-5 sm:grid-cols-2">
                    <Field label="Make dua for" className="sm:col-span-2">
                      <div className="flex gap-2">
                        {(["male", "female"] as const).map((p) => (
                          <button key={p} type="button" onClick={() => set("pronoun", p)} data-testid={`button-pronoun-${p}`}
                            className={cn("flex-1 rounded-xl border px-4 py-3 transition-colors", form.pronoun === p ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card hover:bg-muted")}>
                            {p === "male" ? "Him" : "Her"}
                          </button>
                        ))}
                      </div>
                    </Field>
                    <Field label="Date of birth (optional)"><Input type="date" value={form.birthDate} onChange={(e) => set("birthDate", e.target.value)} className="h-12 rounded-xl bg-card" data-testid="input-birthdate" /></Field>
                    <Field label="…or year of birth"><Input inputMode="numeric" value={form.birthDate ? String(new Date(form.birthDate).getFullYear()) : form.birthYear} disabled={!!form.birthDate} onChange={(e) => set("birthYear", e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="1948" className="h-12 rounded-xl bg-card" data-testid="input-birthyear" /></Field>
                    <Field label="Date of passing (optional)"><Input type="date" value={form.passingDate} onChange={(e) => set("passingDate", e.target.value)} className="h-12 rounded-xl bg-card" data-testid="input-passingdate" /></Field>
                    <Field label="…or year of passing"><Input inputMode="numeric" value={form.passingDate ? String(new Date(form.passingDate).getFullYear()) : form.passingYear} disabled={!!form.passingDate} onChange={(e) => set("passingYear", e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="2023" className="h-12 rounded-xl bg-card" data-testid="input-passingyear" /></Field>
                    <Field label="Your relationship to them" className="sm:col-span-2">
                      <Input value={form.relationship} onChange={(e) => set("relationship", e.target.value)} placeholder="Grandfather" className="h-12 rounded-xl bg-card" data-testid="input-relationship" />
                    </Field>
                  </div>
                </StepFrame>
              )}

              {effectiveStep === 3 && <PhotoStep form={form} set={set} />}

              {effectiveStep === 4 && (
                <StepFrame title="Causes they cared about" sub="Start with a suggestion or search in your own words. You can skip this step and add causes later from My Memorials. Visitors give on LaunchGood; Quboor does not process donations.">
                  <div className="space-y-4">
                    <LaunchGoodCampaignSearch
                      selectedCauses={form.causes}
                      disabled={form.causes.length >= 3}
                      onAdd={(cause) => set("causes", [...form.causes, cause])}
                    />
                    {form.causes.map((c, i) => (
                      <motion.div key={i} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="grid gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-[1fr_1.3fr_auto]">
                        <Input value={c.name} onChange={(e) => set("causes", form.causes.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} placeholder="Water well in Tharparkar" className="h-11 rounded-xl" data-testid={`input-cause-name-${i}`} />
                        <Input value={c.url} onChange={(e) => set("causes", form.causes.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} onBlur={() => set("causes", form.causes.map((x, j) => (j === i ? { ...x, url: normUrl(x.url) } : x)))} placeholder="https://…" className="h-11 rounded-xl" data-testid={`input-cause-url-${i}`} />
                        <button onClick={() => set("causes", form.causes.filter((_, j) => j !== i))} className="grid h-11 w-11 place-items-center rounded-xl text-muted-foreground hover:bg-muted hover:text-destructive" aria-label="Remove cause" data-testid={`button-remove-cause-${i}`}><X className="h-4 w-4" /></button>
                      </motion.div>
                    ))}
                    {form.causes.length < 3 && (
                      <button onClick={() => set("causes", [...form.causes, { name: "", url: "" }])} className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-accent/60 py-5 text-sm text-muted-foreground transition-colors hover:bg-accent/5 hover:text-foreground" data-testid="button-add-cause">
                        <Plus className="h-4 w-4" /> Add a cause ({3 - form.causes.length} left)
                      </button>
                    )}
                  </div>
                </StepFrame>
              )}

              {effectiveStep === 5 && <PreviewStep form={form} />}

              {effectiveStep === 6 && status === "published" ? (
                <div className="flex flex-col items-center py-10 text-center" data-testid="status-published">
                  <div className="dusk arch relative grid h-48 w-36 place-items-center">
                    <motion.span className="h-3 w-3 rounded-full bg-[hsl(33_82%_60%)]" animate={{ opacity: [0.4, 1, 0.4] }} transition={{ duration: 3, repeat: Infinity }} />
                  </div>
                  <p className="mt-8 text-[11px] uppercase tracking-[0.3em] text-accent">Ready to share</p>
                  <h2 className="mt-3 font-display text-4xl text-primary">{form.fullName}'s page is live</h2>
                  <p className="mt-3 max-w-md text-muted-foreground">For this demo, pages publish immediately. In a full service, a person would review each page before it goes live.</p>
                  {id && <SharePanel id={id} name={form.fullName} janazah={{ at: form.janazahAt || null, location: form.janazahLocationName || null }} />}
                  <Link href={`/memorial/${id}`} className="mt-6 rounded-full border border-border px-7 py-3 text-sm text-primary" data-testid="link-view-live">View live page</Link>
                </div>
              ) : effectiveStep === 6 ? (
                <StepFrame title="Ready to share" sub="For this demo, pages publish immediately. In a full service, a person would review each page before it goes live.">
                  <ul className="space-y-2 rounded-2xl border border-border bg-card p-5 text-sm">
                    <Row ok={!!form.fullName.trim()} label={form.fullName || "Full name"} />
                    <Row ok={!!form.janazahAt} label={formatJanazah(form.janazahAt) || "Janazah date and time"} optional />
                    <Row ok={!!form.janazahLocationName.trim()} label={form.janazahLocationName || "Janazah location"} />
                    <Row ok={!!form.burialFundUrl.trim()} label={form.burialFundUrl.trim() ? `Burial fund: ${form.burialFundName.trim() || "link added"}` : "Fund for burial costs"} optional />
                    <Row ok={!!yr(form.passingDate, form.passingYear)} label="Year of passing" optional />
                    <Row ok={!!form.photoUrl} label="Photo" optional />
                    <Row ok={!!form.tribute.trim()} label="Tribute" optional />
                    <Row ok={form.causes.some((c) => c.name && c.url)} label={`${form.causes.filter((c) => c.name && c.url).length} cause(s)`} optional />
                  </ul>
                  {missingBasics.length > 0 && <p className="mt-4 text-sm text-destructive">Please add {missingBasics.join(", ")} before publishing.</p>}
                  {publishError && <p className="mt-4 text-sm text-destructive" role="alert">{publishError}</p>}
                  {!authed ? (
                    <div className="mt-8">
                      <SignInPanel
                        title="One last step before sharing"
                        subtitle="Verify your phone so you can return to this page. No SMS is sent in the demo."
                        submitLabel="Verify and publish"
                        onSignedIn={publishPage}
                      />
                    </div>
                  ) : (
                      <button onClick={publishPage} disabled={missingBasics.length > 0 || isPublishing} className="mt-8 w-full rounded-full bg-primary py-4 font-display text-xl text-primary-foreground disabled:opacity-50 sm:w-auto sm:px-12" data-testid="button-publish">
                      {isPublishing ? "Publishing…" : "Publish memorial"}
                    </button>
                  )}
                </StepFrame>
              ) : null}
            </motion.div>
          </AnimatePresence>

          {(!id || authed) && effectiveStep < 6 && (
            <div className="mt-12 flex items-center justify-between border-t border-border pt-6">
              <button onClick={() => go(effectiveStep - 1)} disabled={effectiveStep === 1} className="rounded-full px-5 py-2.5 text-sm text-muted-foreground hover:text-foreground disabled:opacity-0" data-testid="button-back">Back</button>
              <div className="flex gap-2">
                {id && !isLive && <button onClick={() => { if (timer.current) clearTimeout(timer.current); save(form); }} className="rounded-full border border-border px-5 py-2.5 text-sm hover:bg-muted" data-testid="button-save">Save</button>}
                {id && isLive && (
                  <button onClick={finishEditing} disabled={missingBasics.length > 0} className="rounded-full border border-border px-5 py-2.5 text-sm hover:bg-muted disabled:opacity-50" data-testid="button-done-editing">Done</button>
                )}
                <button onClick={() => go(effectiveStep + 1)} className="rounded-full bg-primary px-7 py-2.5 text-sm text-primary-foreground" data-testid="button-next">
                  {effectiveStep === 4 && !form.causes.some((cause) => cause.name.trim() && cause.url.trim()) ? "Skip for now" : "Next"}
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function StepFrame({ title, sub, children }: { title: string; sub: string; children: ReactNode }) {
  return (
    <div>
      <h2 className="font-display text-4xl text-primary md:text-5xl">{title}</h2>
      <p className="mt-2 max-w-lg text-muted-foreground">{sub}</p>
      <div className="mt-8">{children}</div>
    </div>
  );
}

function Field({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return <div className={cn("space-y-2", className)}><Label className="text-sm text-muted-foreground">{label}</Label>{children}</div>;
}

function Row({ ok, label, optional }: { ok: boolean; label: string; optional?: boolean }) {
  return (
    <li className="flex items-center gap-3">
      <span className={cn("grid h-5 w-5 place-items-center rounded-full", ok ? "bg-primary text-primary-foreground" : "border border-input")}>{ok && <Check className="h-3 w-3" />}</span>
      <span className={cn(!ok && "text-muted-foreground")}>{label}</span>
      {optional && !ok && <span className="text-xs text-muted-foreground">optional</span>}
    </li>
  );
}

function PhotoStep({ form, set }: { form: Form; set: <K extends keyof Form>(k: K, v: Form[K]) => void }) {
  const { toast } = useToast();
  const req = useRequestUploadUrl();
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const drag = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null);
  const SIZE = 240;
  // Photo shape (width / height). A landscape photo at zoom 1 already shows its full
  // height in the circle, so up/down has nothing to move; nudge the zoom so it can.
  const [aspect, setAspect] = useState(1);
  useEffect(() => {
    if (!form.photoUrl) return;
    const img = new Image();
    img.onload = () => img.naturalHeight && setAspect(img.naturalWidth / img.naturalHeight);
    img.src = form.photoUrl;
  }, [form.photoUrl]);
  const NUDGE_ZOOM = 1.3;
  const needsZoomFor = (axis: "x" | "y") => form.photoZoom <= 1.01 && (axis === "y" ? aspect >= 0.99 : aspect <= 1.01);
  const pan = (axis: "x" | "y", v: number) => {
    if (needsZoomFor(axis)) set("photoZoom", NUDGE_ZOOM);
    set(axis === "x" ? "photoCropX" : "photoCropY", v);
  };

  const upload = async (file: File) => {
    if (!file.type.startsWith("image/")) { toast({ title: "Please choose an image" }); return; }
    setUploading(true);
    try {
      const { uploadURL, objectPath } = await req.mutateAsync({ data: { name: file.name, size: file.size, contentType: file.type } });
      const res = await fetch(uploadURL, { method: "PUT", body: file, headers: { "Content-Type": file.type } });
      if (!res.ok) throw new Error("upload");
      set("photoUrl", `/api/storage${objectPath}`);
      set("photoCropX", 50); set("photoCropY", 50); set("photoZoom", 1);
    } catch {
      toast({ title: "Upload didn't finish", description: "Please try again with a smaller image." });
    } finally {
      setUploading(false);
    }
  };

  const onDown = (e: RPointerEvent<HTMLDivElement>) => {
    if (!form.photoUrl) return;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, cx: form.photoCropX, cy: form.photoCropY };
  };
  const onMove = (e: RPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const k = 100 / SIZE / form.photoZoom;
    const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (Math.abs(dx) > 4) pan("x", clamp(d.cx - dx * k));
    if (Math.abs(dy) > 4) pan("y", clamp(d.cy - dy * k));
  };

  return (
    <StepFrame title="A face to remember" sub="Choose a photo, then drag inside the circle to frame it.">
      <div className="grid items-start gap-10 md:grid-cols-[auto_1fr]">
        <div className="flex flex-col items-center">
          <div onPointerDown={onDown} onPointerMove={onMove} onPointerUp={() => (drag.current = null)} onPointerCancel={() => (drag.current = null)}
            className={cn("relative touch-none rounded-full p-2 ring-1 ring-accent/50", form.photoUrl && "cursor-grab active:cursor-grabbing")} data-testid="crop-frame">
            <Portrait url={form.photoUrl} name={form.fullName || "Q"} x={form.photoCropX} y={form.photoCropY} zoom={form.photoZoom} className="h-[240px] w-[240px] text-2xl" />
            {uploading && <div className="absolute inset-2 grid place-items-center rounded-full bg-background/70 text-sm">Uploading…</div>}
          </div>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} data-testid="input-photo" />
          <button onClick={() => fileRef.current?.click()} disabled={uploading} className="mt-5 inline-flex items-center gap-2 rounded-full border border-border px-5 py-2.5 text-sm hover:bg-muted" data-testid="button-upload-photo">
            <ImagePlus className="h-4 w-4" /> {form.photoUrl ? "Choose another photo" : "Upload a photo"}
          </button>
          {form.photoUrl && <button onClick={() => set("photoUrl", null)} className="mt-2 text-xs text-muted-foreground underline" data-testid="button-remove-photo">Remove photo</button>}
        </div>
        <div className="space-y-7">
          <div className={cn("space-y-6", !form.photoUrl && "pointer-events-none opacity-40")}>
            <div><Label className="text-sm text-muted-foreground">Zoom</Label><Slider className="mt-3" min={1} max={3} step={0.05} value={[form.photoZoom]} onValueChange={([v]) => set("photoZoom", v)} data-testid="slider-zoom" /></div>
            <div><Label className="text-sm text-muted-foreground">Left · right</Label><Slider className="mt-3" min={0} max={100} step={1} value={[form.photoCropX]} onValueChange={([v]) => pan("x", v)} data-testid="slider-x" /></div>
            <div><Label className="text-sm text-muted-foreground">Up · down</Label><Slider className="mt-3" min={0} max={100} step={1} value={[form.photoCropY]} onValueChange={([v]) => pan("y", v)} data-testid="slider-y" /></div>
          </div>
          <div className="space-y-2">
            <Label className="text-sm text-muted-foreground">A one-line tribute (optional)</Label>
            <Input value={form.tribute} maxLength={140} onChange={(e) => set("tribute", e.target.value)} placeholder="He never let a guest leave hungry." className="h-12 rounded-xl bg-card font-display text-lg italic" data-testid="input-tribute" />
            <p className="text-right text-xs text-muted-foreground">{form.tribute.length}/140</p>
          </div>
        </div>
      </div>
    </StepFrame>
  );
}

const BURIAL_PROMPTS = [
  { label: "Janazah and burial costs", query: "burial" },
  { label: "Funeral expenses", query: "funeral" },
];

function BurialFundFields({ form, set }: { form: Form; set: <K extends keyof Form>(k: K, v: Form[K]) => void }) {
  const hasFund = !!form.burialFundUrl.trim();
  const [open, setOpen] = useState(hasFund || !!form.burialFundName.trim());
  useEffect(() => {
    if (hasFund) setOpen(true); // an existing page's fund loads after the first render
  }, [hasFund]);
  if (!open) {
    return (
      <div className="mt-8 rounded-2xl border border-accent/50 bg-secondary/40 p-5" data-testid="card-burial-fund-prompt">
        <p className="flex items-center gap-2 text-[11px] uppercase tracking-[0.3em] text-accent">
          <HandHeart className="h-4 w-4" /> Optional
        </p>
        <p className="mt-2 font-display text-2xl text-primary">Raising money for the janazah or burial?</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Add the fundraiser and it shows near the top of the page, so people who want to help can give straight away.
        </p>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mt-4 inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm text-primary-foreground"
          data-testid="button-add-burial-fund"
        >
          <Plus className="h-4 w-4" /> Add a burial costs fund
        </button>
      </div>
    );
  }
  return (
    <div className="mt-8 rounded-2xl border border-accent/50 bg-secondary/40 p-5" data-testid="panel-burial-fund">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 font-display text-2xl text-primary"><HandHeart className="h-5 w-5 text-accent" /> Funeral and burial costs</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Shown near the top of the page, in Funeral and Memorial mode. Visitors give on the fundraiser&rsquo;s site; Quboor never handles money.
          </p>
        </div>
        <button
          type="button"
          onClick={() => { set("burialFundName", ""); set("burialFundUrl", ""); setOpen(false); }}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-muted hover:text-destructive"
          aria-label="Remove burial fund"
          data-testid="button-remove-burial-fund"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      {!hasFund && (
        <div className="mt-3">
          <LaunchGoodCampaignSearch
            selectedCauses={[]}
            startOpen
            prompts={BURIAL_PROMPTS}
            heading="Find the family's fundraiser"
            intro="Search active LaunchGood campaigns by name, or paste a link to any fundraiser below."
            onAdd={(campaign) => { set("burialFundName", campaign.name); set("burialFundUrl", campaign.url); }}
          />
        </div>
      )}
      <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1.3fr]">
        <Input value={form.burialFundName} maxLength={120} onChange={(e) => set("burialFundName", e.target.value)} placeholder="Help with Amina's burial costs" className="h-11 rounded-xl bg-card" aria-label="Fund title" data-testid="input-burial-fund-name" />
        <Input type="url" value={form.burialFundUrl} onChange={(e) => set("burialFundUrl", e.target.value)} onBlur={() => set("burialFundUrl", normUrl(form.burialFundUrl))} placeholder="https://www.launchgood.com/…" className="h-11 rounded-xl bg-card" aria-label="Fund link" data-testid="input-burial-fund-url" />
      </div>
    </div>
  );
}

function PreviewStep({ form }: { form: Form }) {
  const [mode, setMode] = useState<"phone" | "web">("phone");
  const p = toPayload(form);
  const hasCauses = (p.causes ?? []).length > 0;
  const m = {
    fullName: p.fullName ?? "", pronoun: form.pronoun, mode: "funeral" as const, birthYear: p.birthYear ?? null, passingYear: p.passingYear ?? null,
    birthDate: p.birthDate ?? null, passingDate: p.passingDate ?? null, relationship: p.relationship ?? null, tribute: p.tribute ?? null,
    janazahAt: p.janazahAt ?? null, janazahLocationName: p.janazahLocationName ?? null,
    janazahMapUrl: p.janazahMapUrl ?? null, extraJanazahNotes: p.extraJanazahNotes ?? null,
    photoUrl: form.photoUrl, photoCropX: form.photoCropX, photoCropY: form.photoCropY, photoZoom: form.photoZoom, causes: p.causes ?? [], duaCount: 0,
    burialFundName: p.burialFundName ?? null, burialFundUrl: p.burialFundUrl ?? null,
  };
  return (
    <StepFrame
      title="As visitors will see it"
      sub={hasCauses
        ? "This shows the page’s Funeral mode. Added causes appear on the same link after you switch to Memorial mode."
        : "You can add causes later from My Memorials. They appear on the same link after you switch to Memorial mode."}
    >
      <div className="mb-6 inline-flex rounded-full border border-border bg-card p-1">
        {([["phone", Smartphone, "Phone"], ["web", Monitor, "Web"]] as const).map(([k, Icon, l]) => (
          <button key={k} onClick={() => setMode(k)} data-testid={`button-preview-${k}`} className={cn("inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm transition-colors", mode === k ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>
            <Icon className="h-4 w-4" /> {l}
          </button>
        ))}
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={mode} initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.98 }} transition={{ duration: 0.35 }}>
          {mode === "phone" ? (
            <div className="mx-auto w-[340px] rounded-[2.75rem] border-[10px] border-[hsl(222_35%_16%)] bg-background shadow-2xl">
              <div className="mx-auto mt-2 h-5 w-24 rounded-full bg-[hsl(222_35%_16%)]" />
              <div className="h-[620px] overflow-y-auto rounded-b-[2rem]"><MemorialView m={m} compact preview /></div>
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-border bg-background shadow-xl">
              <div className="flex items-center gap-2 border-b border-border bg-muted/60 px-4 py-2.5">
                <span className="h-2.5 w-2.5 rounded-full bg-border" /><span className="h-2.5 w-2.5 rounded-full bg-border" /><span className="h-2.5 w-2.5 rounded-full bg-border" />
                <span className="ml-3 truncate rounded-full bg-card px-3 py-1 text-xs text-muted-foreground">quboor / memorial</span>
              </div>
              <div className="max-h-[680px] overflow-y-auto"><MemorialView m={m} preview /></div>
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </StepFrame>
  );
}
