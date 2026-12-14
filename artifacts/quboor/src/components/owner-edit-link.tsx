import { Link } from "wouter";
import { PenLine } from "lucide-react";
import {
  getListCreatorMemorialsQueryKey,
  useGetCreatorSession,
  useListCreatorMemorials,
} from "@workspace/api-client-react";

/** "Edit page" for the page's owner only. The server still enforces ownership on every edit. */
export function OwnerEditLink({ id }: { id: number }) {
  const session = useGetCreatorSession();
  const mine = useListCreatorMemorials({
    query: { enabled: !!session.data?.authenticated, queryKey: getListCreatorMemorialsQueryKey() },
  });
  const isOwner = mine.data?.some((m) => m.id === id) ?? false;
  if (!isOwner) return null;
  return (
    <Link
      href={`/create/${id}`}
      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card/80 px-4 py-2 text-sm text-primary hover:bg-muted"
      data-testid="link-edit-page"
    >
      <PenLine className="h-3.5 w-3.5" /> Edit page
    </Link>
  );
}
