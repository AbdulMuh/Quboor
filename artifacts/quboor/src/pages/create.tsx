import { useEffect, useRef, useState, type ReactNode, type PointerEvent as RPointerEvent } from "react";
import { Link, useLocation, useParams, useSearch } from "wouter";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ImagePlus, Monitor, Plus, Smartphone, X } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetCreatorSession,
  useSignOutCreator,
  getGetCreatorSessionQueryKey,
  useCreateMemorialDraft,
  useUpdateMemorial,
  useGetMemorial,
  getGetMemorialQueryKey,
  useSubmitMemorialForReview,
  useRequestUploadUrl,
  getListCreatorMemorialsQueryKey,
  type Memorial,
  type MemorialUpdate,
  type MemorialCause,
} from "@workspace/api-client-react";
import { SignInPanel } from "@/components/sign-in-panel";
import { MemorialView } from "@/components/memorial-view";
import { Portrait } from "@/components/portrait";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const STEPS = ["Begin", "Their details", "A photo", "Causes", "Preview", "Share"];

interface Form {
  fullName: string;
  pronoun: "male" | "female";
  birthDate: string;
  birthYear: string;
  passingDate: string;
  passingYear: string;
  relationship: string;
  tribute: string;
  photoUrl: string | null;
  photoCropX: number;
  photoCropY: number;
  photoZoom: number;
  causes: MemorialCause[];
}

const EMPTY: Form = {
  fullName: "", pronoun: "male", birthDate: "", birthYear: "", passingDate: "", passingYear: "",
  relationship: "", tribute: "", photoUrl: null, photoCropX: 50, photoCropY: 50, photoZoom: 1, causes: [],
};

function fromMemorial(m: Memorial): Form {
  return {
    fullName: m.fullName ?? "", pronoun: m.pronoun ?? "male",
    birthDate: m.birthDate?.slice(0, 10) ?? "", birthYear: m.birthYear ? String(m.birthYear) : "",
    passingDate: m.passingDate?.slice(0, 10) ?? "", passingYear: m.passingYear ? String(m.passingYear) : "",
    relationship: m.relationship ?? "", tribute: m.tribute ?? "", photoUrl: m.photoUrl,
    photoCropX: m.photoCropX ?? 50, photoCropY: m.photoCropY ?? 50, photoZoom: m.photoZoom ?? 1, causes: m.causes ?? [],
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
    relationship: f.relationship.trim() || null, tribute: f.tribute.trim() || null,
    photoUrl: f.photoUrl, photoCropX: f.photoCropX, photoCropY: f.photoCropY, photoZoom: f.photoZoom,
    causes: f.causes.filter((c) => c.name.trim() && c.url.trim()).map((c) => ({ name: c.name.trim(), url: normUrl(c.url) })),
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
  const initialStep = Number(new URLSearchParams(search).get("step")) || (id ? 2 : 1);
  const [step, setStep] = useState(initialStep);
  const [dir, setDir] = useState(1);
  const [form, setForm] = useState<Form>(EMPTY);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");

  const memorial = useGetMemorial(id ?? 0, { query: { enabled: !!id, queryKey: getGetMemorialQueryKey(id ?? 0) } });
  const createDraft = useCreateMemorialDraft();
  const update = useUpdateMemorial();
  const submit = useSubmitMemorialForReview();
  const signOut = useSignOutCreator();

  const initializedFor = useRef<number | null>(null);
  const lastSaved = useRef<string>("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mutateRef = useRef(update.mutateAsync);
  mutateRef.current = update.mutateAsync;

  useEffect(() => {
    if (memorial.data && id && initializedFor.current !== id) {
      initializedFor.current = id;
      const f = fromMemorial(memorial.data);
      setForm(f);
      lastSaved.current = JSON.stringify(toPayload(f));
    }
  }, [memorial.data, id]);

  const save = async (f: Form) => {
    if (!id) return;
    const payload = toPayload(f);
    const key = JSON.stringify(payload);
    if (key === lastSaved.current) return;
    setSaveState("saving");
    try {
      const m = await mutateRef.current({ id, data: payload });
      lastSaved.current = key;
      qc.setQueryData(getGetMemorialQueryKey(id), m);
      setSaveState("saved");
    } catch {
      setSaveState("error");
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

  const go = async (n: number) => {
    if (timer.current) clearTimeout(timer.current);
    await save(form);
    setDir(n > step ? 1 : -1);
    setStep(n);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // No sign-in to start: the draft lives on this device until the creator verifies
  // their phone at the last step, when the server hands it to their account.
  const beginPage = () => {
    if (id) { void go(2); return; }
    createDraft.mutate(
      { data: { fullName: "", pronoun: "male", causes: [] } },
      {
        onSuccess: (m) => {
          qc.invalidateQueries({ queryKey: getListCreatorMemorialsQueryKey() });
          navigate(`/create/${m.id}?step=2`);
          setDir(1);
          setStep(2);
        },
        onError: () => toast({ title: "Couldn't start a draft", description: "Please try again." }),
      },
    );
  };

  const effectiveStep = step;
  const status = memorial.data?.status;
  const missing = [!form.fullName.trim() && "their full name", !yr(form.passingDate, form.passingYear) && "the year they passed"].filter(Boolean) as string[];

  const doSubmit = async () => {
    if (!id) return;
    await save(form);
    submit.mutate({ id }, {
      onSuccess: (m) => {
        qc.setQueryData(getGetMemorialQueryKey(id), m);
        qc.invalidateQueries({ queryKey: getListCreatorMemorialsQueryKey() });
      },
      onError: () => toast({ title: "Couldn't submit", description: "Please check the details and try again." }),
    });
  };

  if (id && memorial.isError) {
    return (
      <div className="mx-auto max-w-md px-5 py-20 text-center" data-testid="status-draft-unavailable">
        <h2 className="font-display text-3xl text-primary">We can't open this draft</h2>
        <p className="mt-3 text-muted-foreground">It may belong to another device or account. If it's yours, sign in with the phone number you used.</p>
        <Link href="/create" className="mt-8 inline-block rounded-full bg-primary px-7 py-3 text-primary-foreground">Start a new page</Link>
      </div>
    );
  }

  if (session.isLoading || (id && memorial.isLoading)) {
    return <div className="mx-auto max-w-5xl px-5 py-16"><Skeleton className="h-8 w-64 bg-muted" /><Skeleton className="mt-8 h-80 w-full rounded-3xl bg-muted" /></div>;
  }

  return (
    <div className="mx-auto max-w-6xl px-5 py-10 md:py-14">
      <div className="grid gap-10 md:grid-cols-[220px_1fr]">
        <aside>
          <p className="text-[11px] uppercase tracking-[0.3em] text-accent">New memorial</p>
          <ol className="mt-5 hidden space-y-1 md:block">
            {STEPS.map((s, i) => {
              const n = i + 1;
              const done = n < effectiveStep;
              const active = n === effectiveStep;
              return (
                <li key={s}>
                  <button disabled={!id || n === 1} onClick={() => go(n)} data-testid={`button-step-${n}`}
                    className={cn("flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left text-sm transition-colors", active ? "text-primary" : "text-muted-foreground", id && n !== 1 && "hover:bg-muted/60")}>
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
          <p className="mt-2 text-sm md:hidden">Step {effectiveStep} of 6 · {STEPS[effectiveStep - 1]}</p>
          {id && (
            <p className="mt-6 text-xs text-muted-foreground" data-testid="status-autosave">
              {saveState === "saving" ? "Saving…" : saveState === "saved" ? "Draft saved" : saveState === "error" ? "Couldn't save — will retry" : "Saves as you write"}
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
                <div className="max-w-md">
                  <h2 className="font-display text-4xl text-primary">{authed ? `Welcome back, ${session.data?.name?.split(" ")[0] ?? ""}` : "Create a page to remember them"}</h2>
                  <p className="mt-3 text-muted-foreground">
                    {authed
                      ? "Your draft will save to your account as you go."
                      : "Start right away. We only ask for your phone number at the end, when you're ready to share."}
                  </p>
                  <div className="mt-8 flex flex-wrap gap-3">
                    <button onClick={beginPage} disabled={createDraft.isPending} className="rounded-full bg-primary px-7 py-3 text-primary-foreground disabled:opacity-60" data-testid="button-continue-signed-in">
                      {createDraft.isPending ? "Preparing…" : "Begin"}
                    </button>
                    {authed && (
                      <button onClick={() => signOut.mutate(undefined, { onSuccess: (d) => qc.setQueryData(getGetCreatorSessionQueryKey(), d) })} className="rounded-full px-5 py-3 text-sm text-muted-foreground hover:text-foreground" data-testid="button-not-you">Not you? Sign out</button>
                    )}
                  </div>
                </div>
              )}

              {effectiveStep === 2 && (
                <StepFrame title="Tell us who they were" sub="Their name, and the years they were given.">
                  <div className="grid gap-5 sm:grid-cols-2">
                    <Field label="Full name" className="sm:col-span-2">
                      <Input value={form.fullName} onChange={(e) => set("fullName", e.target.value)} placeholder="Abdul Rahman Qureshi" className="h-12 rounded-xl bg-card text-lg" data-testid="input-fullname" />
                    </Field>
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
                <StepFrame title="Causes they cared about" sub="Up to three. Visitors can give in their name — a sadaqah jariyah that continues.">
                  <div className="space-y-4">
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

              {effectiveStep === 6 && (
                status === "pending" ? (
                  <div className="flex flex-col items-center py-10 text-center" data-testid="status-pending">
                    <div className="dusk arch relative grid h-48 w-36 place-items-center">
                      <motion.span className="h-3 w-3 rounded-full bg-[hsl(33_82%_60%)]" animate={{ opacity: [0.4, 1, 0.4] }} transition={{ duration: 3, repeat: Infinity }} />
                    </div>
                    <p className="mt-8 text-[11px] uppercase tracking-[0.3em] text-accent">Pending review</p>
                    <h2 className="mt-3 font-display text-4xl text-primary">{form.fullName}'s page is with us</h2>
                    <p className="mt-3 max-w-md text-muted-foreground">A reviewer will look it over with care, usually within a day. We'll publish it, or send a gentle note if anything needs changing.</p>
                    <Link href="/my-memorials" className="mt-8 rounded-full bg-primary px-7 py-3 text-primary-foreground" data-testid="link-to-my-memorials">Go to my memorials</Link>
                  </div>
                ) : status === "published" ? (
                  <div className="py-10 text-center">
                    <h2 className="font-display text-4xl text-primary">This page is live</h2>
                    <Link href={`/memorial/${id}`} className="mt-6 inline-block rounded-full bg-primary px-7 py-3 text-primary-foreground" data-testid="link-view-live">View live page</Link>
                  </div>
                ) : !authed ? (
                  <div className="max-w-md" data-testid="step-share-signin">
                    <SignInPanel title="One last step" subtitle="Verify your phone number to share this page. It lets you come back to edit it and receive dua updates. We never show it publicly." />
                  </div>
                ) : (
                  <StepFrame title="Ready to share" sub="Every page is read by a person before it goes live, to keep this place safe and dignified.">
                    <ul className="space-y-2 rounded-2xl border border-border bg-card p-5 text-sm">
                      <Row ok={!!form.fullName.trim()} label={form.fullName || "Full name"} />
                      <Row ok={!!yr(form.passingDate, form.passingYear)} label="Year of passing" />
                      <Row ok={!!form.photoUrl} label="Photo" optional />
                      <Row ok={!!form.tribute.trim()} label="Tribute" optional />
                      <Row ok={form.causes.some((c) => c.name && c.url)} label={`${form.causes.filter((c) => c.name && c.url).length} cause(s)`} optional />
                    </ul>
                    {missing.length > 0 && <p className="mt-4 text-sm text-destructive">Please add {missing.join(" and ")} before submitting.</p>}
                    <button onClick={doSubmit} disabled={missing.length > 0 || submit.isPending} className="mt-8 w-full rounded-full bg-primary py-4 font-display text-xl text-primary-foreground disabled:opacity-50 sm:w-auto sm:px-12" data-testid="button-submit-review">
                      {submit.isPending ? "Submitting…" : status === "changes_requested" ? "Resubmit for review" : "Submit for review"}
                    </button>
                  </StepFrame>
                )
              )}
            </motion.div>
          </AnimatePresence>

          {id && effectiveStep > 1 && !(effectiveStep === 6) && (
            <div className="mt-12 flex items-center justify-between border-t border-border pt-6">
              <button onClick={() => go(effectiveStep - 1)} disabled={effectiveStep === 2} className="rounded-full px-5 py-2.5 text-sm text-muted-foreground hover:text-foreground disabled:opacity-0" data-testid="button-back">Back</button>
              <div className="flex gap-2">
                <button onClick={() => { if (timer.current) clearTimeout(timer.current); save(form); }} className="rounded-full border border-border px-5 py-2.5 text-sm hover:bg-muted" data-testid="button-save">Save</button>
                <button onClick={() => go(effectiveStep + 1)} className="rounded-full bg-primary px-7 py-2.5 text-sm text-primary-foreground" data-testid="button-next">Next</button>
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
    set("photoCropX", clamp(d.cx - (e.clientX - d.x) * k));
    set("photoCropY", clamp(d.cy - (e.clientY - d.y) * k));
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
            <div><Label className="text-sm text-muted-foreground">Left · right</Label><Slider className="mt-3" min={0} max={100} step={1} value={[form.photoCropX]} onValueChange={([v]) => set("photoCropX", v)} data-testid="slider-x" /></div>
            <div><Label className="text-sm text-muted-foreground">Up · down</Label><Slider className="mt-3" min={0} max={100} step={1} value={[form.photoCropY]} onValueChange={([v]) => set("photoCropY", v)} data-testid="slider-y" /></div>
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

function PreviewStep({ form }: { form: Form }) {
  const [mode, setMode] = useState<"phone" | "web">("phone");
  const p = toPayload(form);
  const m = {
    fullName: p.fullName ?? "", pronoun: form.pronoun, birthYear: p.birthYear ?? null, passingYear: p.passingYear ?? null,
    birthDate: p.birthDate ?? null, passingDate: p.passingDate ?? null, relationship: p.relationship ?? null, tribute: p.tribute ?? null,
    photoUrl: form.photoUrl, photoCropX: form.photoCropX, photoCropY: form.photoCropY, photoZoom: form.photoZoom, causes: p.causes ?? [], duaCount: 0,
  };
  return (
    <StepFrame title="As visitors will see it" sub="Take a moment. This is how their page will appear.">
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
              <div className="h-[620px] overflow-y-auto rounded-b-[2rem]"><MemorialView m={m} compact preview onDua={() => {}} /></div>
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-border bg-background shadow-xl">
              <div className="flex items-center gap-2 border-b border-border bg-muted/60 px-4 py-2.5">
                <span className="h-2.5 w-2.5 rounded-full bg-border" /><span className="h-2.5 w-2.5 rounded-full bg-border" /><span className="h-2.5 w-2.5 rounded-full bg-border" />
                <span className="ml-3 truncate rounded-full bg-card px-3 py-1 text-xs text-muted-foreground">quboor / memorial</span>
              </div>
              <div className="max-h-[680px] overflow-y-auto"><MemorialView m={m} preview onDua={() => {}} /></div>
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </StepFrame>
  );
}
