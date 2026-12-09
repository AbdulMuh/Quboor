import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { motion } from "framer-motion";
import { Search, Shuffle } from "lucide-react";
import {
  useListPublishedMemorials,
  getListPublishedMemorialsQueryKey,
  useGetCommunityStats,
  getRandomMemorial,
} from "@workspace/api-client-react";
import { Portrait } from "@/components/portrait";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { asset, fmt, lifespan } from "@/lib/quboor";

export default function Home() {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [finding, setFinding] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setSearch(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  const params = search ? { search } : undefined;
  const list = useListPublishedMemorials(params, { query: { queryKey: getListPublishedMemorialsQueryKey(params) } });
  const stats = useGetCommunityStats();

  const showSomeone = async () => {
    setFinding(true);
    try {
      const m = await getRandomMemorial();
      navigate(`/memorial/${m.id}`);
    } catch {
      toast({ title: "No memorials yet", description: "When the first page is published, you'll find it here." });
    } finally {
      setFinding(false);
    }
  };

  return (
    <div>
      <section className="dusk relative overflow-hidden text-[hsl(38_45%_92%)]">
        <img src={asset("courtyard.jpg")} alt="" className="absolute inset-0 h-full w-full object-cover opacity-35 mix-blend-luminosity" />
        <div className="absolute inset-0 bg-gradient-to-b from-[hsl(222_42%_14%/.4)] via-transparent to-[hsl(222_42%_12%/.9)]" />
        <div className="relative mx-auto grid max-w-6xl gap-12 px-5 pb-16 pt-20 md:grid-cols-[1.4fr_1fr] md:pb-24 md:pt-32">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}>
            <p className="text-[11px] uppercase tracking-[0.4em] text-[hsl(33_82%_64%)]">A quiet place to remember</p>
            <h1 className="mt-6 font-display text-5xl leading-[0.98] md:text-7xl">
              Every name here<br />
              <em className="text-[hsl(33_82%_68%)]">is still loved.</em>
            </h1>
            <p className="mt-6 max-w-md text-white/75">
              Sit a while with someone you never met. Read their name, make a dua for them, and leave a little light where it is needed.
            </p>
            <div className="mt-10 flex flex-wrap gap-3">
              <button onClick={showSomeone} disabled={finding} data-testid="button-show-someone" className="inline-flex items-center gap-2 rounded-full bg-[hsl(33_82%_56%)] px-7 py-3.5 font-medium text-[hsl(222_42%_14%)] transition-transform hover:-translate-y-0.5 disabled:opacity-70">
                <Shuffle className="h-4 w-4" /> {finding ? "Finding someone…" : "Show me someone"}
              </button>
              <Link href="/create" data-testid="link-hero-create" className="rounded-full border border-white/25 px-7 py-3.5 text-white/90 transition-colors hover:bg-white/10">
                Create a memorial
              </Link>
            </div>
          </motion.div>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5, duration: 1 }} className="flex items-end gap-10 md:flex-col md:items-start md:justify-end md:gap-8 md:border-l md:border-white/15 md:pl-10">
            <div>
              <p className="font-display text-5xl md:text-6xl" data-testid="text-total-duas">{stats.isLoading ? "…" : fmt(stats.data?.totalDuasMade)}</p>
              <p className="mt-1 text-sm text-white/60">duas made, together</p>
            </div>
            <div>
              <p className="font-display text-3xl md:text-4xl" data-testid="text-published-count">{stats.isLoading ? "…" : fmt(stats.data?.publishedMemorials)}</p>
              <p className="mt-1 text-sm text-white/60">souls remembered{stats.data?.duasToday ? ` · ${fmt(stats.data.duasToday)} duas today` : ""}</p>
            </div>
          </motion.div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-14 md:py-20">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <p className="star-rule w-40 text-[11px] uppercase tracking-[0.3em]">The courtyard</p>
            <h2 className="mt-3 font-display text-4xl text-primary">Those we remember</h2>
          </div>
          <label className="relative block w-full md:w-80">
            <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name" data-testid="input-search" className="h-12 w-full rounded-full border border-input bg-card pl-11 pr-4 outline-none transition-shadow focus:ring-2 focus:ring-ring/40" />
          </label>
        </div>

        <div className="mt-10">
          {list.isLoading ? (
            <div className="grid grid-cols-2 gap-x-5 gap-y-10 sm:grid-cols-3 lg:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="flex flex-col items-center">
                  <Skeleton className="arch h-52 w-full max-w-[200px] bg-muted" />
                  <Skeleton className="mt-4 h-5 w-32 bg-muted" />
                </div>
              ))}
            </div>
          ) : list.isError ? (
            <div className="rounded-3xl border border-border bg-card p-10 text-center">
              <p className="font-display text-2xl">The courtyard is quiet for a moment.</p>
              <button onClick={() => list.refetch()} data-testid="button-retry-list" className="mt-5 rounded-full bg-primary px-6 py-2.5 text-sm text-primary-foreground">Try again</button>
            </div>
          ) : !list.data?.length ? (
            <div className="flex flex-col items-center py-16 text-center">
              <div className="arch h-32 w-24 border border-dashed border-accent/60" />
              <p className="mt-6 font-display text-2xl text-primary">{search ? `No one named "${search}" yet` : "No memorials have been published yet"}</p>
              <p className="mt-2 max-w-sm text-muted-foreground">{search ? "Try another spelling, or a family name." : "Be the first to remember someone here."}</p>
              {!search && <Link href="/create" data-testid="link-empty-create" className="mt-6 rounded-full bg-primary px-6 py-2.5 text-sm text-primary-foreground">Create a memorial</Link>}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-x-5 gap-y-12 sm:grid-cols-3 lg:grid-cols-4">
              {list.data.map((m, i) => (
                <motion.div key={m.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.05, 0.6), duration: 0.7 }}>
                  <Link href={`/memorial/${m.id}`} data-testid={`card-memorial-${m.id}`} className="group flex flex-col items-center text-center">
                    <div className="arch relative grid h-52 w-full max-w-[200px] place-items-center border border-border bg-card transition-all duration-500 group-hover:-translate-y-1 group-hover:border-accent/60 group-hover:shadow-[0_20px_40px_-24px_hsl(222_42%_22%/.5)]">
                      <Portrait url={m.photoUrl} name={m.fullName} x={m.photoCropX} y={m.photoCropY} zoom={m.photoZoom} className="h-28 w-28 text-sm md:h-32 md:w-32" />
                      <span className="absolute bottom-3 text-[11px] text-muted-foreground">{fmt(m.duaCount)} duas</span>
                    </div>
                    <p className="mt-4 font-display text-xl leading-tight text-primary">{m.fullName}</p>
                    <p className="mt-1 text-xs tracking-[0.2em] text-muted-foreground">{lifespan(m)}</p>
                  </Link>
                </motion.div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
