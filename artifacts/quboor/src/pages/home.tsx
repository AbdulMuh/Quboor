import { useState } from "react";
import { Link } from "wouter";
import { motion } from "framer-motion";
import { ChevronDown, MapPin, Navigation } from "lucide-react";
import { asset, directionsUrl } from "@/lib/quboor";

// Placeholder janazahs for the demo (fictional people and places). In production a family would choose
// whether their janazah is listed; until that exists, this list is static and labelled as demo data.
const DEMO_JANAZAHS = [
  { name: "Ibrahim Rahman", when: "after Dhuhr", dayOffset: 0, place: "Masjid An-Noor (demo)" },
  { name: "Maryam Qureshi", when: "after Asr", dayOffset: 0, place: "Al-Huda Islamic Center (demo)" },
  { name: "Hassan Ali", when: "after Dhuhr", dayOffset: 1, place: "Masjid Al-Rahma (demo)" },
];

function dayLabel(offset: number) {
  return offset === 0 ? "today" : offset === 1 ? "tomorrow" : `in ${offset} days`;
}

export default function Home() {
  const [openJanazah, setOpenJanazah] = useState<number | null>(null);
  const [cemeteryOpen, setCemeteryOpen] = useState(false);

  return (
    <div>
      <section className="dusk relative overflow-hidden text-[hsl(38_45%_92%)]">
        <img src={asset("courtyard.jpg")} alt="" className="absolute inset-0 h-full w-full object-cover opacity-30 mix-blend-luminosity" />
        <div className="absolute inset-0 bg-gradient-to-b from-[hsl(222_42%_14%/.45)] via-transparent to-[hsl(222_42%_12%/.9)]" />
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 1.2 }}
          className="relative mx-auto max-w-3xl px-5 pb-16 pt-20 md:pb-24 md:pt-28"
        >
          <p className="text-[11px] uppercase tracking-[0.4em] text-white/60">In loving memory</p>
          <h1 className="mt-6 font-display text-4xl leading-[1.05] md:text-6xl">One page for those we've lost.</h1>
          <p className="mt-6 max-w-lg text-white/75">
            Share the janazah details, then a lasting place to pray for them and give in their name. One link and one card,
            for family and friends.
          </p>
          <div className="mt-10">
            <Link
              href="/create"
              data-testid="link-hero-create"
              className="inline-block rounded-full bg-[hsl(38_45%_92%)] px-7 py-3.5 font-medium text-[hsl(222_42%_14%)] transition-opacity hover:opacity-90"
            >
              Start a page
            </Link>
            <p className="mt-4 max-w-sm text-sm text-white/55">
              No account needed to begin. Received a link? Open it to visit their page.
            </p>
          </div>
        </motion.div>
      </section>

      <section data-testid="section-near-you" className="mx-auto max-w-3xl px-5 py-14 md:py-20">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-display text-3xl text-primary md:text-4xl">Near you</h2>
          <span className="rounded-full border border-border px-2.5 py-0.5 text-[11px] uppercase tracking-[0.15em] text-muted-foreground">
            Demo data
          </span>
        </div>
        <p className="mt-3 text-muted-foreground">Pray at a janazah, or for those buried where you stand.</p>

        <h3 className="mt-10 text-[11px] uppercase tracking-[0.3em] text-muted-foreground">Janazahs today and tomorrow</h3>
        <ul className="mt-4 divide-y divide-border overflow-hidden rounded-3xl border border-border bg-card">
          {DEMO_JANAZAHS.map((j, i) => {
            const open = openJanazah === i;
            return (
              <li key={j.name}>
                <button
                  type="button"
                  onClick={() => setOpenJanazah(open ? null : i)}
                  aria-expanded={open}
                  data-testid={`row-janazah-${i}`}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
                >
                  <span className="min-w-0">
                    <span className="block font-display text-lg leading-tight text-primary">{j.name}</span>
                    <span className="mt-1 block text-sm text-muted-foreground">
                      Janazah {j.when} {dayLabel(j.dayOffset)} · {j.place}
                    </span>
                  </span>
                  <ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
                </button>
                {open && (
                  <div className="px-5 pb-5">
                    <a
                      href={directionsUrl(j.place)}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-testid={`link-janazah-directions-${i}`}
                      className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm text-primary-foreground"
                    >
                      <Navigation className="h-4 w-4" /> Directions
                    </a>
                    <p className="mt-3 text-sm text-muted-foreground">
                      In Quboor, families choose whether their janazah is listed here.
                    </p>
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        <h3 className="mt-12 text-[11px] uppercase tracking-[0.3em] text-muted-foreground">At a cemetery?</h3>
        <div className="mt-4 rounded-3xl border border-border bg-card p-5">
          <p className="text-foreground/80">See who is buried close by and make dua for them.</p>
          <button
            type="button"
            onClick={() => setCemeteryOpen((v) => !v)}
            aria-expanded={cemeteryOpen}
            data-testid="link-home-nearby"
            className="mt-4 inline-flex items-center gap-2 rounded-full border border-border px-5 py-2.5 text-sm text-primary transition-colors hover:bg-muted"
          >
            <MapPin className="h-4 w-4" /> I'm at a cemetery
          </button>
          {cemeteryOpen && (
            <p data-testid="text-nearby-note" className="mt-4 text-sm text-muted-foreground">
              Nearby shows those buried close to where you stand, from families who opted in. Demo cemetery: Garden of Peace
              Cemetery (seeded).
            </p>
          )}
        </div>

        <p className="mt-14 text-center text-sm text-muted-foreground">
          Memorial pages are shared by link or QR code only; there is no public list.
        </p>
      </section>
    </div>
  );
}
