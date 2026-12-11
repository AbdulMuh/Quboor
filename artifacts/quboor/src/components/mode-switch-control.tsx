import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  getGetMemorialQueryKey,
  getListCreatorMemorialsQueryKey,
  useGetCreatorSession,
  useListCreatorMemorials,
  useSwitchMemorialMode,
  type Memorial,
} from "@workspace/api-client-react";
import { ArrowRight } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

interface Props {
  id: number;
  mode: Memorial["mode"];
}

export function ModeSwitchControl({ id, mode }: Props) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const session = useGetCreatorSession();
  const creatorMemorials = useListCreatorMemorials({
    query: {
      enabled: !!session.data?.authenticated,
      queryKey: getListCreatorMemorialsQueryKey(),
    },
  });
  const switchMode = useSwitchMemorialMode();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isOwner = creatorMemorials.data?.some((memorial) => memorial.id === id) ?? false;

  if (!isOwner || mode !== "funeral") return null;

  const confirmSwitch = async () => {
    setError(null);
    try {
      const updated = await switchMode.mutateAsync({ id });
      queryClient.setQueryData(getGetMemorialQueryKey(id), updated);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getGetMemorialQueryKey(id) }),
        queryClient.invalidateQueries({ queryKey: getListCreatorMemorialsQueryKey() }),
      ]);
      setOpen(false);
      toast({
        title: "Memorial mode is live",
        description: "The page keeps the same link.",
      });
    } catch {
      setError("We couldn't switch modes just now. Please try again.");
    }
  };

  return (
    <section className="mx-auto mb-8 max-w-3xl rounded-2xl border border-accent/30 bg-card/80 p-5" aria-labelledby="mode-switch-title">
      <p className="text-[11px] uppercase tracking-[0.25em] text-accent">Owner controls</p>
      <h2 id="mode-switch-title" className="mt-2 font-display text-2xl text-primary">Move this page to Memorial mode</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        The same link will show the memorial and its causes instead of the Funeral details.
      </p>
      {error && <p className="mt-3 text-sm text-destructive" role="alert">{error}</p>}
      <AlertDialog open={open} onOpenChange={(nextOpen) => !switchMode.isPending && setOpen(nextOpen)}>
        <AlertDialogTrigger asChild>
          <Button className="mt-4 rounded-full px-5" data-testid="button-open-mode-switch">
            Switch to Memorial mode <ArrowRight aria-hidden="true" />
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-2xl">Switch this page to Memorial mode?</AlertDialogTitle>
            <AlertDialogDescription>
              This one-way demo change keeps the same URL. Funeral details will be replaced by the memorial’s causes.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-full" disabled={switchMode.isPending}>Keep Funeral mode</AlertDialogCancel>
            <AlertDialogAction
              className="rounded-full"
              disabled={switchMode.isPending}
              onClick={(event) => {
                event.preventDefault();
                void confirmSwitch();
              }}
              data-testid="button-confirm-mode-switch"
            >
              {switchMode.isPending ? "Switching…" : "Switch mode"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
