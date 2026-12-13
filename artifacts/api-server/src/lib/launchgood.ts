const CAMPAIGN_SEARCH_URL = "https://api2.launchgood.com/campaigns";
const TOKEN_URL = "https://api2.launchgood.com/oauth/token";
const TOKEN_SAFETY_WINDOW_MS = 30_000;
const REQUEST_TIMEOUT_MS = 10_000;
const SEARCH_CACHE_TTL_MS = 60_000;
const SEARCH_CACHE_MAX_ENTRIES = 200;
const DETAILS_CACHE_TTL_MS = 300_000;
const DETAILS_CACHE_MAX_ENTRIES = 200;
const CAMPAIGN_DESCRIPTION_MAX_LENGTH = 2_000;

interface UpstreamCampaign {
  id: string | number;
  name: string;
  url: string;
  status: string;
  imageUrl: string | null;
  country: string | null;
  tagline: string | null;
  location: string | null;
  creatorName: string | null;
  zakatEligible: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function plainTextFromHtml(value: string): string {
  const text = value
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:p|div|li|h[1-6]|blockquote|section|article)>/gi, "\n")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, "\"")
    .replace(/&apos;|&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, digits: string) => {
      const codePoint = Number(digits);
      return codePoint > 0 && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : " ";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, digits: string) => {
      const codePoint = Number.parseInt(digits, 16);
      return codePoint > 0 && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : " ";
    });

  return text
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function cleanOptionalText(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const text = plainTextFromHtml(value);
  return text ? Array.from(text).slice(0, maxLength).join("") : null;
}

function parseTokenResponse(value: unknown): { accessToken: string; expiresIn: number } | null {
  if (!isRecord(value) || typeof value.access_token !== "string" || !value.access_token) {
    return null;
  }
  return {
    accessToken: value.access_token,
    expiresIn:
      typeof value.expires_in === "number" && value.expires_in > 0
        ? value.expires_in
        : 900,
  };
}

function parseUpstreamSearch(value: unknown): UpstreamCampaign[] | null {
  if (!isRecord(value) || !Array.isArray(value.data)) return null;
  const campaigns: UpstreamCampaign[] = [];
  for (const candidate of value.data) {
    if (
      !isRecord(candidate) ||
      !(typeof candidate.id === "string" || typeof candidate.id === "number") ||
      typeof candidate.name !== "string" ||
      typeof candidate.url !== "string" ||
      typeof candidate.status !== "string"
    ) {
      return null;
    }
    campaigns.push({
      id: candidate.id,
      name: candidate.name,
      url: candidate.url,
      status: candidate.status,
      imageUrl: typeof candidate.imageUrl === "string" ? candidate.imageUrl : null,
      country: typeof candidate.country === "string" ? candidate.country : null,
      tagline: cleanOptionalText(candidate.tagline, 255),
      location: cleanOptionalText(candidate.location, 120),
      creatorName: cleanOptionalText(candidate.creatorName, 120),
      zakatEligible: candidate.zakatEligible === true,
    });
  }
  return campaigns;
}

function parseUpstreamCampaignDetails(
  value: unknown,
): { tagline: string | null; description: string | null } | null {
  if (!isRecord(value)) return null;
  if (
    (value.tagline !== undefined && value.tagline !== null && typeof value.tagline !== "string") ||
    (value.description !== undefined && value.description !== null && typeof value.description !== "string")
  ) {
    return null;
  }
  return {
    tagline: cleanOptionalText(value.tagline, 255),
    description: typeof value.description === "string" ? plainTextFromHtml(value.description) : null,
  };
}

export interface LaunchGoodCampaignResult {
  id: string;
  name: string;
  url: string;
  imageUrl: string | null;
  country: string | null;
  tagline: string | null;
  location: string | null;
  creatorName: string | null;
  zakatEligible: boolean;
}

export interface LaunchGoodCampaignDetailsResult {
  tagline: string | null;
  description: string | null;
  descriptionTruncated: boolean;
}

export class LaunchGoodNotConfiguredError extends Error {
  constructor() {
    super("LaunchGood app credentials are not configured.");
    this.name = "LaunchGoodNotConfiguredError";
  }
}

export class LaunchGoodRequestError extends Error {
  constructor(message = "LaunchGood campaign search failed.") {
    super(message);
    this.name = "LaunchGoodRequestError";
  }
}

let cachedToken: { value: string; expiresAt: number } | null = null;
let tokenRequest: Promise<string> | null = null;
const searchCache = new Map<string, { campaigns: LaunchGoodCampaignResult[]; expiresAt: number }>();
const detailsCache = new Map<string, { details: LaunchGoodCampaignDetailsResult; expiresAt: number }>();

function configuredCredentials() {
  const clientId = process.env.LAUNCHGOOD_CLIENT_ID?.trim();
  const clientSecret = process.env.LAUNCHGOOD_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) throw new LaunchGoodNotConfiguredError();
  return { clientId, clientSecret };
}

async function requestAccessToken(force = false): Promise<string> {
  if (
    !force &&
    cachedToken &&
    cachedToken.expiresAt - TOKEN_SAFETY_WINDOW_MS > Date.now()
  ) {
    return cachedToken.value;
  }
  if (tokenRequest) return tokenRequest;

  const { clientId, clientSecret } = configuredCredentials();
  const authorization = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const body = new URLSearchParams({
    grant_type: "client_credentials",
    scope: "campaigns:read",
  });

  tokenRequest = (async () => {
    let response: Response;
    try {
      response = await fetch(TOKEN_URL, {
        method: "POST",
        headers: {
          Authorization: `Basic ${authorization}`,
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
        },
        body,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new LaunchGoodRequestError();
    }

    if (!response.ok) throw new LaunchGoodRequestError();
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new LaunchGoodRequestError();
    }

    const parsed = parseTokenResponse(payload);
    if (!parsed) throw new LaunchGoodRequestError();

    cachedToken = {
      value: parsed.accessToken,
      expiresAt: Date.now() + parsed.expiresIn * 1000,
    };
    return parsed.accessToken;
  })().finally(() => {
    tokenRequest = null;
  });

  return tokenRequest;
}

function isLaunchGoodCampaignUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:"
      && (parsed.hostname === "launchgood.com" || parsed.hostname.endsWith(".launchgood.com"));
  } catch {
    return false;
  }
}

async function fetchCampaigns(query: string, accessToken: string): Promise<Response> {
  const url = new URL(CAMPAIGN_SEARCH_URL);
  url.searchParams.set("q", query);
  url.searchParams.set("sort", "needs_love");
  url.searchParams.set("limit", "50");

  try {
    return await fetch(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new LaunchGoodRequestError();
  }
}

async function fetchCampaignDetails(id: string, accessToken: string): Promise<Response> {
  const url = new URL(CAMPAIGN_SEARCH_URL);
  url.pathname = `${url.pathname}/${encodeURIComponent(id)}`;

  try {
    return await fetch(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new LaunchGoodRequestError();
  }
}

async function readResponseJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw new LaunchGoodRequestError();
  }
}

export async function searchLaunchGoodCampaigns(query: string): Promise<LaunchGoodCampaignResult[]> {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const cachedSearch = searchCache.get(normalizedQuery);
  if (cachedSearch && cachedSearch.expiresAt > Date.now()) return cachedSearch.campaigns;

  let accessToken = await requestAccessToken();
  let response = await fetchCampaigns(query, accessToken);

  if (response.status === 401) {
    cachedToken = null;
    accessToken = await requestAccessToken(true);
    response = await fetchCampaigns(query, accessToken);
  }
  if (!response.ok) throw new LaunchGoodRequestError();

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new LaunchGoodRequestError();
  }
  const campaigns = parseUpstreamSearch(payload);
  if (!campaigns) throw new LaunchGoodRequestError();

  const results = campaigns
    .filter((campaign) => campaign.status === "active" && isLaunchGoodCampaignUrl(campaign.url))
    .slice(0, 12)
    .map((campaign) => ({
      id: String(campaign.id),
      name: campaign.name,
      url: campaign.url,
      imageUrl: campaign.imageUrl?.startsWith("https://") ? campaign.imageUrl : null,
      country: campaign.country && /^[A-Za-z]{2}$/.test(campaign.country) ? campaign.country.toUpperCase() : null,
      tagline: campaign.tagline,
      location: campaign.location,
      creatorName: campaign.creatorName,
      zakatEligible: campaign.zakatEligible,
    }));

  searchCache.set(normalizedQuery, {
    campaigns: results,
    expiresAt: Date.now() + SEARCH_CACHE_TTL_MS,
  });
  if (searchCache.size > SEARCH_CACHE_MAX_ENTRIES) {
    const firstKey = searchCache.keys().next().value;
    if (firstKey !== undefined) searchCache.delete(firstKey);
  }
  return results;
}

export async function getLaunchGoodCampaignDetails(id: string): Promise<LaunchGoodCampaignDetailsResult> {
  const cached = detailsCache.get(id);
  if (cached && cached.expiresAt > Date.now()) return cached.details;

  let accessToken = await requestAccessToken();
  let response = await fetchCampaignDetails(id, accessToken);
  if (response.status === 401) {
    cachedToken = null;
    accessToken = await requestAccessToken(true);
    response = await fetchCampaignDetails(id, accessToken);
  }
  if (!response.ok) throw new LaunchGoodRequestError();

  const parsed = parseUpstreamCampaignDetails(await readResponseJson(response));
  if (!parsed) throw new LaunchGoodRequestError();

  const descriptionChars = parsed.description ? Array.from(parsed.description) : [];
  const descriptionTruncated = descriptionChars.length > CAMPAIGN_DESCRIPTION_MAX_LENGTH;
  const details: LaunchGoodCampaignDetailsResult = {
    tagline: parsed.tagline,
    description: descriptionChars.length
      ? descriptionChars.slice(0, CAMPAIGN_DESCRIPTION_MAX_LENGTH - (descriptionTruncated ? 1 : 0)).join("")
        + (descriptionTruncated ? "…" : "")
      : null,
    descriptionTruncated,
  };

  detailsCache.set(id, { details, expiresAt: Date.now() + DETAILS_CACHE_TTL_MS });
  if (detailsCache.size > DETAILS_CACHE_MAX_ENTRIES) {
    const firstKey = detailsCache.keys().next().value;
    if (firstKey !== undefined) detailsCache.delete(firstKey);
  }
  return details;
}
