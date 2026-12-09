import { useMemo, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { ArrowLeft } from "lucide-react";
import {
  useGetMemorial,
  getGetMemorialQueryKey,
  useGetDuaStatus,
  getGetDuaStatusQueryKey,
  getRandomMemorial,
} from "@workspace/api-client-react";
import { MemorialView } from "@/components/memorial-view";
import { DuaOverlay } from "@/components/dua-overlay";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { getDeviceId } from "@/lib/quboor";

export default function MemorialPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const deviceId = useMemo(() => getDeviceId(), []);
  const [open, setOpen] = useState(false);
  const [finding, setFinding] = useState(false);

  const memorial = useGetMemorial(id, { query: { enabled: !!id, queryKey: getGetMemorialQueryKey(id) } });
  const status = useGetDuaStatus(id, deviceId, { query: { enabled: !!id, queryKey: getGetDuaStatusQueryKey(id, deviceId) } });

  const another = async () => {
    setFinding(true);
    try {
      const m = await getRandomMemorial({ excludeId: id });
      navigate(`/memorial/${m.id}`);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      toast({ title: "This is the only one for now", description: "As more families share, you'll find others here." });
    } finally {
      setFinding(false);
    }
  };

  return (
    <div className="relative min-h-[80dvh] overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(60%_80%_at_50%_0%,hsl(33_82%_60%/.18),transparent)]" />
      <div className="relative mx-auto max-w-6xl px-5 pt-6">
        <Link href="/" data-testid="link-back-home" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary">
          <ArrowLeft className="h-4 w-4" /> All memorials
        </Link>
      </div>
      {memorial.isLoading ? (
        <div className="flex flex-col items-center px-5 pt-16">
          <Skeleton className="arch h-80 w-64 bg-muted" />
          <Skeleton className="mt-8 h-12 w-72 bg-muted" />
          <Skeleton className="mt-4 h-4 w-32 bg-muted" />
          <Skeleton className="mt-10 h-14 w-full max-w-md rounded-full bg-muted" />
        </div>
      ) : memorial.isError || !memorial.data ? (
        <div className="flex flex-col items-center px-5 py-28 text-center">
          <div className="arch h-32 w-24 border border-dashed border-accent/60" />
          <h1 className="mt-6 font-display text-3xl text-primary">This page could not be found</h1>
          <p className="mt-2 max-w-sm text-muted-foreground">It may still be awaiting review, or the link may be incomplete.</p>
          <div className="mt-6 flex gap-3">
            <button onClick={() => memorial.refetch()} data-testid="button-retry-memorial" className="rounded-full border border-border px-5 py-2.5 text-sm">Try again</button>
            <Link href="/" className="rounded-full bg-primary px-5 py-2.5 text-sm text-primary-foreground" data-testid="link-notfound-home">Return home</Link>
          </div>
        </div>
      ) : (
        <div key={id}>
          <MemorialView
            m={memorial.data}
            onDua={() => setOpen(true)}
            onAnother={another}
            anotherPending={finding}
            prayedToday={status.data?.prayedToday}
          />
          <DuaOverlay open={open} onClose={() => setOpen(false)} memorial={memorial.data} />
        </div>
      )}
    </div>
  );
}
