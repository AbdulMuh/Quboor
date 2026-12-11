import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ExternalLink, X } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useMakeDua,
  getGetMemorialQueryKey,
  getGetDuaStatusQueryKey,
  getGetCommunityStatsQueryKey,
  trackEvent,
  type Memorial,
  type MakeDuaResult,
} from "@workspace/api-client-react";
import { DUA, fmt, getDeviceId, him, his } from "@/lib/quboor";

/** Metrics are fire-and-forget: they must never break or slow the dua flow. */
function track(input: Parameters<typeof trackEvent>[0]) {
  try {
    trackEvent(input).catch(() => {});
  } catch {
    // ignore
  }
}

function isLaunchGood(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === "launchgood.com" || host.endsWith(".launchgood.com");
  } catch {
    return false;
  }
}

function isHttpUrl(url: string): boolean {
  try {
    const { protocol } = new URL(url);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

interface Props {
  open: boolean;
  onClose: () => void;
  memorial: Memorial;
}

export function DuaOverlay({ open, onClose, memorial }: Props) {
  const qc = useQueryClient();
  const makeDua = useMakeDua();
  const [result, setResult] = useState<MakeDuaResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const dua = DUA[memorial.pronoun === "female" ? "female" : "male"];
  const first = memorial.fullName.split(" ")[0];
  const causes = (memorial.causes ?? []).filter((c) => c.name?.trim() && isHttpUrl(c.url)).slice(0, 3);

  useEffect(() => {
    if (open) {
      setResult(null);
      setErr(null);
      track({ name: "dua_started", memorialId: memorial.id, deviceId: getDeviceId(), source: "page" });
    }
    // Log once per opening, not when the memorial object refreshes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);

  const ameen = () => {
    const deviceId = getDeviceId();
    setErr(null);
    makeDua.mutate(
      { id: memorial.id, data: { deviceId } },
      {
        onSuccess: (r) => {
          setResult(r);
          qc.setQueryData<Memorial>(getGetMemorialQueryKey(memorial.id), (old) => (old ? { ...old, duaCount: r.duaCount } : old));
          qc.setQueryData(getGetDuaStatusQueryKey(memorial.id, deviceId), { prayedToday: true, duaCount: r.duaCount });
          qc.invalidateQueries({ queryKey: getGetCommunityStatsQueryKey() });
        },
        onError: () => setErr("We couldn't record this just now. Your dua is still heard — please try again."),
      },
    );
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.6 }}
          className="dusk fixed inset-0 z-50 overflow-y-auto text-[hsl(38_45%_92%)]"
          role="dialog"
          aria-modal="true"
        >
          <button onClick={onClose} data-testid="button-close-dua" className="fixed right-5 top-5 z-10 rounded-full p-2 text-white/60 transition-colors hover:bg-white/10 hover:text-white" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
          <div className="mx-auto flex min-h-[100dvh] max-w-2xl flex-col items-center justify-center px-6 py-16 text-center">
            <AnimatePresence mode="wait">
              {!result ? (
                <motion.div key="recite" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16, filter: "blur(4px)" }} transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}>
                  <p className="text-[11px] uppercase tracking-[0.35em] text-[hsl(33_82%_62%)]">A dua for {memorial.fullName}</p>
                  <motion.p
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.4, duration: 1.4 }}
                    dir="rtl"
                    lang="ar"
                    data-testid="text-dua-arabic"
                    className="font-arabic mt-10 text-[1.7rem] leading-[2.3] md:text-[2.2rem]"
                  >
                    {dua.arabic}
                  </motion.p>
                  <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1, duration: 1 }} className="mt-8 font-display text-lg italic text-white/70 md:text-xl" data-testid="text-dua-translit">
                    {dua.translit}
                  </motion.p>
                  <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.4, duration: 1 }} className="mx-auto mt-6 max-w-lg text-[15px] leading-relaxed text-white/85" data-testid="text-dua-meaning">
                    {dua.meaning}
                  </motion.p>
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.8, duration: 0.8 }} className="mt-12">
                    <button
                      onClick={ameen}
                      disabled={makeDua.isPending}
                      data-testid="button-ameen"
                      className="rounded-full bg-[hsl(33_82%_56%)] px-14 py-4 font-display text-2xl text-[hsl(222_42%_14%)] shadow-[0_0_0_8px_hsl(33_82%_56%/.12)] transition-transform duration-300 hover:scale-[1.03] active:scale-95 disabled:opacity-70"
                    >
                      {makeDua.isPending ? "Ameen…" : "Ameen"}
                    </button>
                    {err && <p className="mt-4 text-sm text-[hsl(18_70%_75%)]">{err}</p>}
                  </motion.div>
                </motion.div>
              ) : (
                <motion.div key="done" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }} className="flex flex-col items-center" data-testid="status-dua-result">
                  <div className="relative grid h-40 w-40 place-items-center">
                    {[0, 1, 2].map((i) => (
                      <motion.span
                        key={i}
                        className="absolute inset-0 rounded-full border border-[hsl(33_82%_60%/.6)]"
                        initial={{ scale: 0.4, opacity: 0.9 }}
                        animate={{ scale: 1.6, opacity: 0 }}
                        transition={{ duration: 2.6, delay: i * 0.8, repeat: Infinity, ease: "easeOut" }}
                      />
                    ))}
                    <span className="h-4 w-4 rounded-full bg-[hsl(33_82%_60%)] shadow-[0_0_40px_10px_hsl(33_82%_60%/.5)]" />
                  </div>
                  <h2 className="mt-8 font-display text-5xl">Ameen.</h2>
                  {result.counted ? (
                    <>
                      <p className="mx-auto mt-5 max-w-md text-white/85">
                        Your dua for {first} has been counted. {memorial.creatorName ? `${memorial.creatorName.split(" ")[0]} and the family` : "The family"} will see it in their dua summary.
                      </p>
                      <p className="mt-6 text-sm tracking-wide text-[hsl(33_82%_66%)]">{fmt(result.duaCount)} duas made for {him(memorial.pronoun)}</p>
                    </>
                  ) : (
                    <p className="mx-auto mt-5 max-w-md text-white/85">
                      You have already added to {his(memorial.pronoun)} count today, so this one isn't tallied — but it is no less heard. Return tomorrow to add to it again.
                    </p>
                  )}
                  {causes.length > 0 && (
                    <motion.section
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 1.6, duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                      className="mt-12 w-full max-w-md border-t border-white/15 pt-8"
                      aria-labelledby="give-in-their-name"
                      data-testid="section-give-after-ameen"
                    >
                      <h3 id="give-in-their-name" className="font-display text-2xl text-white/90">
                        You can also give in {his(memorial.pronoun)} name
                      </h3>
                      <p className="mt-2 text-sm text-white/60">If you wish, here are causes {first} cared about.</p>
                      <ul className="mt-5 space-y-2.5 text-left">
                        {causes.map((c, i) => (
                          <li key={`${c.url}-${i}`}>
                            <a
                              href={c.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() =>
                                track({ name: "cause_clicked", memorialId: memorial.id, deviceId: getDeviceId(), source: "after_ameen" })
                              }
                              data-testid={`link-give-cause-${i}`}
                              className="flex items-center justify-between gap-4 rounded-2xl border border-white/15 px-5 py-3.5 transition-colors hover:bg-white/10"
                            >
                              <span className="min-w-0">
                                <span className="block truncate text-[15px] text-white/90">{c.name}</span>
                                {isLaunchGood(c.url) && <span className="mt-0.5 block text-xs text-accent">on LaunchGood</span>}
                              </span>
                              <ExternalLink className="h-4 w-4 shrink-0 text-white/50" aria-hidden="true" />
                            </a>
                          </li>
                        ))}
                      </ul>
                    </motion.section>
                  )}
                  <button onClick={onClose} data-testid="button-dua-done" className="mt-12 rounded-full border border-white/25 px-8 py-3 text-sm transition-colors hover:bg-white/10">
                    Return to {his(memorial.pronoun)} page
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
