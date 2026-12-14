import type { Memorial } from "@workspace/api-client-react";
import { useState } from "react";
import { ArrowUpRight, BellRing, CalendarDays, HandHeart, MapPin, Navigation } from "lucide-react";
import { motion } from "framer-motion";
import { Portrait } from "@/components/portrait";
import { cn } from "@/lib/utils";
import { directionsUrl, formatJanazah, him, his, lifespan } from "@/lib/quboor";
import { track } from "@/lib/track";

type ViewData = Pick<
  Memorial,
   | "fullName" | "pronoun" | "mode" | "birthYear" | "passingYear" | "birthDate" | "passingDate"
   | "janazahAt" | "janazahLocationName" | "janazahMapUrl" | "extraJanazahNotes"
   | "tribute" | "photoUrl" | "photoCropX" | "photoCropY" | "photoZoom" | "causes" | "duaCount" | "relationship"
   | "burialFundName" | "burialFundUrl"
>;

interface Props {
  m: ViewData;
  /** Set on the live page only; used for anonymous click metrics. */
  memorialId?: number;
  compact?: boolean;
  onDua?: () => void;
  prayedToday?: boolean;
  preview?: boolean;
}

export function MemorialView({ m, memorialId, compact, onDua, prayedToday, preview }: Props) {
  const name = m.fullName || "Their name";
  const span = lifespan(m);
  const causes = m.causes.filter((c) => c.name);
  const janazahAt = formatJanazah(m.janazahAt);
  const hasJanazahDetails = m.mode === "funeral"
    && !!(janazahAt || m.janazahLocationName || m.janazahMapUrl || m.extraJanazahNotes);
  const causesVisible = m.mode === "memorial" && causes.length > 0;
  const burialFundUrl = /^https?:\/\//i.test(m.burialFundUrl ?? "") ? m.burialFundUrl : null;
  const [updatesOpen, setUpdatesOpen] = useState(false);
  return (
    <div className={cn("relative mx-auto flex w-full flex-col items-center text-center", compact ? "px-5 pb-8 pt-8" : "max-w-xl px-5 pb-16 pt-10 md:pt-16")}>
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        className={cn("arch relative grid place-items-center border border-accent/40 bg-card/70", compact ? "h-56 w-44 pt-2" : "h-72 w-56 pt-3 md:h-80 md:w-64")}
      >
        <div className="lamp-glow pointer-events-none absolute -top-6 left-1/2 h-40 w-40 -translate-x-1/2" />
        <Portrait
          url={m.photoUrl}
          name={name}
          x={m.photoCropX}
          y={m.photoCropY}
          zoom={m.photoZoom}
          className={cn("relative text-base", compact ? "h-32 w-32" : "h-40 w-40 md:h-48 md:w-48")}
        />
      </motion.div>

      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25, duration: 0.8 }}>
        <h1 data-testid="text-memorial-name" className={cn("mt-7 font-display font-medium leading-[1.05] text-primary", compact ? "text-3xl" : "text-4xl md:text-6xl")}>
          {name}
        </h1>
        <p className="mt-3 text-[11px] uppercase tracking-[0.3em] text-accent" data-testid="text-page-mode">
          {m.mode === "funeral" ? "Funeral details" : "Memorial"}
        </p>
        {span && <p data-testid="text-memorial-years" className="mt-3 text-sm tracking-[0.3em] text-muted-foreground">{span}</p>}
        {m.tribute && (
          <p data-testid="text-memorial-tribute" className={cn("mx-auto mt-5 max-w-md font-display italic text-foreground/80", compact ? "text-lg" : "text-xl md:text-2xl")}>
            “{m.tribute}”
          </p>
        )}
      </motion.div>

      {hasJanazahDetails && (
        <section className="mt-8 w-full rounded-2xl border border-accent/30 bg-card/80 p-5 text-left shadow-sm" aria-labelledby="janazah-heading" data-testid="section-janazah">
          <h2 id="janazah-heading" className="font-display text-2xl text-primary">Janazah details</h2>
          <div className="mt-4 space-y-3 text-sm">
            {janazahAt && (
              <p className="flex items-start gap-3" data-testid="text-janazah-time">
                <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                <span>{janazahAt}</span>
              </p>
            )}
            {m.mode === "funeral" && !janazahAt && (
              <p className="flex items-start gap-3 text-muted-foreground" data-testid="text-janazah-time-tbc">
                <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                <span>Time to be confirmed</span>
              </p>
            )}
            {m.janazahLocationName && (
              <p className="flex items-start gap-3" data-testid="text-janazah-location">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                <span>{m.janazahLocationName}</span>
              </p>
            )}
            {m.janazahLocationName?.trim() && (
              <a href={preview ? undefined : directionsUrl(m.janazahLocationName)} target="_blank" rel="noopener noreferrer" className="ml-7 inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-primary-foreground" data-testid="link-janazah-directions">
                <Navigation className="h-3.5 w-3.5" /> Directions
              </a>
            )}
            {m.janazahMapUrl && (
              <a href={preview ? undefined : m.janazahMapUrl} target="_blank" rel="noopener noreferrer" className="ml-3 inline-flex items-center gap-1 text-primary underline underline-offset-4" data-testid="link-janazah-map">
                Map link from family <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            )}
            {m.extraJanazahNotes && <p className="pl-7 text-muted-foreground" data-testid="text-janazah-notes">{m.extraJanazahNotes}</p>}
          </div>
          {/* Subscribe (roadmap): an honest placeholder until there is a real messaging channel. */}
          <div className="mt-4 border-t border-border/60 pt-3">
            <button
              type="button"
              onClick={() => setUpdatesOpen((open) => !open)}
              aria-expanded={updatesOpen}
              className="inline-flex items-center gap-1.5 text-sm text-primary underline-offset-4 hover:underline"
              data-testid="button-get-updates"
            >
              <BellRing className="h-3.5 w-3.5 text-accent" /> Get updates
            </button>
            {updatesOpen && (
              <p className="mt-2 text-sm text-muted-foreground" data-testid="text-get-updates">
                Update alerts are coming soon. Until then, keep this link: it always shows the latest time and place,
                and anything the family adds later.
              </p>
            )}
          </div>
        </section>
      )}

      {burialFundUrl && (
        <section
          className="mt-6 w-full rounded-2xl border border-accent/50 bg-secondary/40 p-5 text-left"
          aria-labelledby="burial-fund-heading"
          data-testid="section-burial-fund"
        >
          <p className="flex items-center gap-2 text-[11px] uppercase tracking-[0.3em] text-accent">
            <HandHeart className="h-4 w-4" /> Funeral and burial costs
          </p>
          <h2 id="burial-fund-heading" className="mt-2 font-display text-2xl text-primary" data-testid="text-burial-fund-name">
            {m.burialFundName?.trim() || `Help with ${his(m.pronoun)} janazah and burial`}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            The family has shared a fund for {his(m.pronoun)} funeral costs. Giving is optional and happens on the fundraiser&rsquo;s site.
          </p>
          <a
            href={preview ? undefined : burialFundUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              if (!preview && memorialId) track("expenses_clicked", { memorialId, source: m.mode });
            }}
            className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2.5 text-sm text-primary-foreground"
            data-testid="link-burial-fund"
          >
            Contribute in {his(m.pronoun)} name <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
          <p className="mt-2 text-xs text-muted-foreground" data-testid="text-burial-fund-host">Opens {hostOf(burialFundUrl)}</p>
        </section>
      )}

      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5, duration: 0.8 }} className="mt-9 w-full">
        <button
          type="button"
          onClick={onDua}
          disabled={!onDua}
          data-testid="button-make-dua"
          className="group relative w-full overflow-hidden rounded-full bg-primary px-6 py-4 text-primary-foreground shadow-[0_12px_30px_-12px_hsl(222_42%_22%/.6)] transition-transform duration-300 hover:-translate-y-0.5 active:translate-y-0 disabled:cursor-default"
        >
          <span className="absolute inset-0 translate-y-full bg-[radial-gradient(circle_at_50%_100%,hsl(33_82%_55%/.45),transparent_70%)] transition-transform duration-700 group-hover:translate-y-0" />
          <span className="relative font-display text-xl">{prayedToday ? `Make dua for ${him(m.pronoun)} again` : `Make dua for ${him(m.pronoun)}`}</span>
        </button>
      </motion.div>

      {causesVisible && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7, duration: 0.8 }} className="mt-12 w-full text-left">
          <p className="star-rule text-[11px] uppercase tracking-[0.3em]">Causes {him(m.pronoun) === "her" ? "she" : "he"} held dear</p>
          <ul className="mt-4 divide-y divide-border/70 rounded-2xl border border-border/70 bg-card/60">
            {causes.map((c, i) => (
              <li key={i}>
                <a
                  href={preview ? undefined : c.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    if (!preview && memorialId) track("cause_clicked", { memorialId, source: "memorial_page" });
                  }}
                  data-testid={`link-cause-${i}`}
                  className="group flex items-center justify-between gap-3 px-5 py-4 transition-colors hover:bg-secondary/40"
                >
                  <span>
                    <span className="block font-medium">{c.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">Support in {his(m.pronoun)} name</span>
                  </span>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-accent transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </a>
              </li>
            ))}
          </ul>
        </motion.div>
      )}

    </div>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "an external site";
  }
}
