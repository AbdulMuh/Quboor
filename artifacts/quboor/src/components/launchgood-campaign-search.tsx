import { useEffect, useState } from "react";
import {
  getGetLaunchGoodCampaignDetailsQueryKey,
  getSearchLaunchGoodCampaignsQueryKey,
  useGetLaunchGoodCampaignDetails,
  useSearchLaunchGoodCampaigns,
  type LaunchGoodCampaign,
} from "@workspace/api-client-react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { MemorialCause } from "@workspace/api-client-react";
import { cn } from "@/lib/utils";

interface Props {
  selectedCauses: MemorialCause[];
  onAdd: (cause: MemorialCause) => void;
  disabled?: boolean;
  /** Suggested searches shown as chips. Defaults to general causes. */
  prompts?: { label: string; query: string }[];
  heading?: string;
  intro?: string;
  /** Start with the search panel open even when something is selected. */
  startOpen?: boolean;
}

const STARTER_PROMPTS = [
  { label: "Food and clean water", query: "water" },
  { label: "Emergency relief", query: "emergency" },
  { label: "Medical care", query: "medical" },
  { label: "Education and family support", query: "education family support" },
];

export function LaunchGoodCampaignSearch({
  selectedCauses,
  onAdd,
  disabled,
  prompts = STARTER_PROMPTS,
  heading = "Start with what mattered to them",
  intro = "Choose a starting point or search in your own words. These suggestions search active LaunchGood campaigns.",
  startOpen,
}: Props) {
  const [searchText, setSearchText] = useState("");
  const [query, setQuery] = useState("");
  const [activePrompt, setActivePrompt] = useState<string | null>(null);
  const [openDetailsId, setOpenDetailsId] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(
    () => !!startOpen || !selectedCauses.some((cause) => cause.name.trim() && cause.url.trim()),
  );
  const selectedCount = selectedCauses.filter((cause) => cause.name.trim() && cause.url.trim()).length;

  useEffect(() => {
    if (selectedCount > 0) setIsOpen(false);
  }, [selectedCount]);

  useEffect(() => {
    const timeout = window.setTimeout(() => setQuery(searchText.trim()), 350);
    return () => window.clearTimeout(timeout);
  }, [searchText]);

  const typedQuery = searchText.trim();
  const hasVisibleQuery = query.length >= 2 && query === typedQuery;
  const isDebouncing = typedQuery.length >= 2 && query !== typedQuery;
  const queryParams = { q: query };
  const results = useSearchLaunchGoodCampaigns(queryParams, {
    query: {
      enabled: query.length >= 2,
      queryKey: getSearchLaunchGoodCampaignsQueryKey(queryParams),
      staleTime: 30_000,
      retry: false,
    },
  });

  const errorStatus = (results.error as { status?: number } | null)?.status;
  const selectedUrls = new Set(selectedCauses.map((cause) => cause.url));

  const addCampaign = (campaign: { name: string; url: string }) => {
    onAdd({ name: campaign.name, url: campaign.url });
    setIsOpen(false);
    setSearchText("");
    setQuery("");
    setActivePrompt(null);
    setOpenDetailsId(null);
  };

  const searchPrompt = (prompt: { label: string; query: string }) => {
    setActivePrompt(prompt.query);
    setSearchText(prompt.query);
    setQuery(prompt.query);
    setOpenDetailsId(null);
  };

  if (disabled) {
    return (
      <div className="rounded-2xl border border-border bg-card/70 px-4 py-3 text-sm text-muted-foreground" data-testid="status-cause-limit">
        You’ve added three causes. Remove one below to choose a different campaign.
      </div>
    );
  }

  if (!isOpen) {
    return (
      <div className="rounded-2xl border border-accent/30 bg-card/70 p-4">
        <Button
          type="button"
          variant="outline"
          onClick={() => setIsOpen(true)}
          className="w-full rounded-xl"
          data-testid="button-add-another-cause"
        >
          {selectedCount > 0 ? "Add another cause" : "Find a LaunchGood campaign"}
        </Button>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-accent/30 bg-card/70 p-4" data-testid="panel-launchgood-search">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-medium text-primary">{heading}</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{intro}</p>
        </div>
        {selectedCount > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setIsOpen(false)}
            className="shrink-0 rounded-full px-2 text-muted-foreground"
            data-testid="button-close-cause-search"
          >
            Close
          </Button>
        )}
      </div>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Suggested cause searches">
        {prompts.map((prompt) => (
          <Button
            key={prompt.query}
            type="button"
            variant={activePrompt === prompt.query ? "secondary" : "outline"}
            size="sm"
            disabled={disabled}
            aria-pressed={activePrompt === prompt.query}
            onClick={() => searchPrompt(prompt)}
            className="rounded-full"
            data-testid={`button-cause-suggestion-${prompt.query.replaceAll(" ", "-")}`}
          >
            {prompt.label}
          </Button>
        ))}
      </div>
      <Input
        value={searchText}
        disabled={disabled}
        onChange={(event) => {
          setSearchText(event.target.value);
          setActivePrompt(null);
          setOpenDetailsId(null);
        }}
        placeholder="Or search by campaign name or cause"
        aria-label="Search LaunchGood campaigns"
        className="mt-3 h-11 rounded-xl bg-background"
        data-testid="input-launchgood-search"
      />

      {isDebouncing && (
        <p className="mt-3 text-sm text-muted-foreground" role="status">Updating campaign search…</p>
      )}
      {!disabled && typedQuery.length < 2 && (
        <p className="mt-2 text-xs text-muted-foreground">You can change the search or skip this for now.</p>
      )}
      {hasVisibleQuery && results.isFetching && (
        <p className="mt-3 text-sm text-muted-foreground" role="status">Searching LaunchGood…</p>
      )}
      {hasVisibleQuery && results.isError && (
        <p className="mt-3 text-sm text-destructive" role="alert" data-testid="text-launchgood-error">
          {errorStatus === 503
            ? "LaunchGood search is not configured yet. You can still add a link manually below."
            : "LaunchGood search is unavailable right now. You can still add a link manually below."}
        </p>
      )}
      {hasVisibleQuery && results.isSuccess && results.data.campaigns.length === 0 && (
        <p className="mt-3 text-sm text-muted-foreground">No active campaigns matched. Try another search or add a link manually.</p>
      )}
      {hasVisibleQuery && !!results.data?.campaigns.length && (
        <ul className="mt-3 divide-y divide-border rounded-xl border border-border bg-background">
          {results.data.campaigns.map((campaign) => {
            const selected = selectedUrls.has(campaign.url);
            return (
              <li key={campaign.id} className="flex items-center justify-between gap-3 p-3">
                <div className="flex min-w-0 flex-1 items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="line-clamp-2 text-sm font-medium text-foreground">{campaign.name}</p>
                    <CampaignMeta campaign={campaign} />
                    <CampaignDetailsDisclosure
                      campaign={campaign}
                      isOpen={openDetailsId === campaign.id}
                      onToggle={() => setOpenDetailsId((current) => current === campaign.id ? null : campaign.id)}
                    />
                  </div>
                  <Button
                    type="button"
                    variant={selected ? "secondary" : "outline"}
                    size="sm"
                    disabled={selected || disabled}
                    onClick={() => addCampaign(campaign)}
                    className={cn("shrink-0 rounded-full", selected && "opacity-70")}
                    data-testid={`button-add-launchgood-${campaign.id}`}
                  >
                    {selected ? "Added" : "Add"}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {disabled && <p className="mt-2 text-xs text-muted-foreground">Remove a selected cause before adding another.</p>}
    </div>
  );
}

function CampaignDetailsDisclosure({
  campaign,
  isOpen,
  onToggle,
}: {
  campaign: LaunchGoodCampaign;
  isOpen: boolean;
  onToggle: () => void;
}) {
  const details = useGetLaunchGoodCampaignDetails(campaign.id, {
    query: {
      enabled: isOpen,
      queryKey: getGetLaunchGoodCampaignDetailsQueryKey(campaign.id),
      staleTime: 300_000,
      retry: false,
    },
  });
  const detailsId = `launchgood-details-${campaign.id}`;

  return (
    <div className="mt-1">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={onToggle}
        aria-expanded={isOpen}
        aria-controls={detailsId}
        className="h-7 gap-1.5 rounded-full px-2 text-xs text-muted-foreground hover:text-primary"
        data-testid={`button-campaign-details-${campaign.id}`}
      >
        <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", isOpen && "rotate-180")} />
        {isOpen ? "Hide details" : "See campaign details"}
      </Button>
      <div
        id={detailsId}
        hidden={!isOpen}
        className="mt-2 rounded-xl border border-border/70 bg-muted/40 p-3 text-sm"
        data-testid={`panel-campaign-details-${campaign.id}`}
      >
        {(details.data?.tagline ?? campaign.tagline) && (
          <p className="font-medium text-foreground" data-testid={`text-campaign-tagline-${campaign.id}`}>{details.data?.tagline ?? campaign.tagline}</p>
        )}
        {details.isLoading && <p className="mt-1 text-muted-foreground" role="status">Loading campaign story…</p>}
        {details.isError && (
          <p className="mt-1 text-muted-foreground" role="alert">
            The story preview is unavailable right now. Open the campaign on LaunchGood to read its story.
          </p>
        )}
        {details.isSuccess && details.data.description && (
          <p className="mt-1 whitespace-pre-line leading-relaxed text-muted-foreground">
            {details.data.description}
          </p>
        )}
        {details.isSuccess && !details.data.description && !details.data.tagline && (
          <p className="mt-1 text-muted-foreground">
            A story preview isn’t available for this campaign. Open the campaign on LaunchGood to read more.
          </p>
        )}
        {details.isSuccess && !details.data.description && details.data.tagline && (
          <p className="mt-1 text-muted-foreground">Open the campaign on LaunchGood to read its full story.</p>
        )}
        {details.isSuccess && details.data.descriptionTruncated && (
          <p className="mt-2 text-xs text-muted-foreground">Showing an excerpt. Open LaunchGood for the full story.</p>
        )}
        <a
          href={campaign.url}
          target="_blank"
          rel="noreferrer"
          className="mt-2 inline-block text-xs font-medium text-primary underline-offset-4 hover:underline"
          data-testid={`link-launchgood-full-${campaign.id}`}
        >
          Open campaign on LaunchGood
        </a>
      </div>
    </div>
  );
}

/** "EG" → 🇪🇬 (regional-indicator letters). Purely decorative. */
function flagEmoji(code: string | null | undefined) {
  if (!code || !/^[A-Z]{2}$/.test(code)) return "";
  return String.fromCodePoint(...Array.from(code).map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}

/** "EG" → "Egypt", in the visitor's language. Falls back to the code. */
function countryName(code: string | null | undefined) {
  if (!code) return null;
  try {
    return new Intl.DisplayNames(undefined, { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** One quiet line under the campaign name: flag + place · organiser · zakat. */
function CampaignMeta({ campaign }: { campaign: LaunchGoodCampaign }) {
  const place = campaign.location || countryName(campaign.country);
  const flag = flagEmoji(campaign.country);
  if (!place && !campaign.creatorName && !campaign.zakatEligible) return null;
  return (
    <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground" data-testid={`text-campaign-meta-${campaign.id}`}>
      {place && (
        <span>
          {flag && <span aria-hidden="true" className="mr-1">{flag}</span>}
          {place}
        </span>
      )}
      {place && campaign.creatorName && <span aria-hidden="true">·</span>}
      {campaign.creatorName && <span className="min-w-0 truncate">by {campaign.creatorName}</span>}
      {campaign.zakatEligible && (
        <span className="rounded-full border border-accent/40 px-2 py-px text-[10px] uppercase tracking-wide">Zakat eligible</span>
      )}
    </p>
  );
}
