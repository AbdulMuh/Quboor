const CAMPAIGN_SEARCH_URL = "https://api2.launchgood.com/campaigns";
const TOKEN_URL = "https://api2.launchgood.com/oauth/token";
const MCP_URL = "https://mcp.launchgood.com/mcp";
const MCP_RESOURCE = "https://mcp.launchgood.com";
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
    });
  }
  return campaigns;
}

function parseUpstreamCampaignDetails(
  value: unknown,
): { tagline: string | null; description: string | null; url: string | null } | null {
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
    url: typeof value.url === "string" && isLaunchGoodCampaignUrl(value.url) ? value.url : null,
  };
}

export interface LaunchGoodCampaignResult {
  id: string;
  name: string;
  url: string;
  imageUrl: string | null;
  country: string | null;
  tagline: string | null;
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

const tokenCache = new Map<string, { value: string; expiresAt: number }>();
const tokenRequests = new Map<string, Promise<string>>();
const searchCache = new Map<string, { campaigns: LaunchGoodCampaignResult[]; expiresAt: number }>();
const detailsCache = new Map<string, { details: LaunchGoodCampaignDetailsResult; expiresAt: number }>();

function configuredCredentials() {
  const clientId = process.env.LAUNCHGOOD_CLIENT_ID?.trim();
  const clientSecret = process.env.LAUNCHGOOD_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) throw new LaunchGoodNotConfiguredError();
  return { clientId, clientSecret };
}

async function requestAccessToken(force = false, resource?: string): Promise<string> {
  const cacheKey = resource ?? "launchgood-api";
  const cached = tokenCache.get(cacheKey);
  if (!force && cached && cached.expiresAt - TOKEN_SAFETY_WINDOW_MS > Date.now()) {
    return cached.value;
  }
  const existingRequest = tokenRequests.get(cacheKey);
  if (existingRequest) return existingRequest;

  const { clientId, clientSecret } = configuredCredentials();
  const authorization = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const body = new URLSearchParams({
    grant_type: "client_credentials",
    scope: "campaigns:read",
  });
  if (resource) body.set("resource", resource);

  const request = (async () => {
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

    if (!response.ok) {
      if (resource) console.info(`[LaunchGood] resource token request returned ${response.status}`);
      throw new LaunchGoodRequestError();
    }
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new LaunchGoodRequestError();
    }

    const parsed = parseTokenResponse(payload);
    if (!parsed) throw new LaunchGoodRequestError();

    tokenCache.set(cacheKey, {
      value: parsed.accessToken,
      expiresAt: Date.now() + parsed.expiresIn * 1000,
    });
    return parsed.accessToken;
  })().finally(() => {
    tokenRequests.delete(cacheKey);
  });

  tokenRequests.set(cacheKey, request);
  return request;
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

function parseMcpMessage(value: string, contentType: string | null, expectedId: number): unknown {
  const candidates = contentType?.includes("text/event-stream")
    ? value
        .split(/\r?\n/)
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trim())
    : [value];

  for (const candidate of candidates) {
    if (!candidate || candidate === "[DONE]") continue;
    try {
      const message: unknown = JSON.parse(candidate);
      if (isRecord(message) && message.id === expectedId) return message;
      if (candidates.length === 1) return message;
    } catch {
      continue;
    }
  }
  return null;
}

function extractMcpCampaignContent(value: unknown): string | null {
  if (!isRecord(value) || !isRecord(value.result) || value.result.isError === true) return null;
  const result = value.result;
  const structured = result.structuredContent;
  if (isRecord(structured)) {
    for (const key of ["description", "story", "content", "text"]) {
      if (typeof structured[key] === "string") {
        const text = plainTextFromHtml(structured[key] as string);
        if (text) return text;
      }
    }
  }

  if (!Array.isArray(result.content)) return null;
  const contentText = result.content
    .filter((block): block is Record<string, unknown> => (
      isRecord(block) && block.type === "text" && typeof block.text === "string"
    ))
    .map((block) => block.text as string)
    .join("\n");
  if (!contentText.trim()) return null;

  try {
    const parsed: unknown = JSON.parse(contentText);
    if (isRecord(parsed)) {
      for (const key of ["description", "story", "content", "text"]) {
        if (typeof parsed[key] === "string") {
          const text = plainTextFromHtml(parsed[key]);
          if (text) return text;
        }
      }
    }
  } catch {
    // The MCP tool may return plain text or Markdown rather than JSON.
  }
  return plainTextFromHtml(contentText) || null;
}

async function getMcpCampaignContent(
  id: string,
  campaignUrl: string | null,
  accessToken: string,
): Promise<string | null> {
  if (!campaignUrl) return null;

  let sessionId: string | null = null;
  let protocolVersion = "2025-03-26";
  const send = async (
    message: Record<string, unknown>,
    expectedId: number | null,
  ): Promise<unknown> => {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json, text/event-stream",
      "Content-Type": "application/json",
    };
    if (sessionId) headers["Mcp-Session-Id"] = sessionId;
    if (message.method !== "initialize") headers["MCP-Protocol-Version"] = protocolVersion;

    let response: Response;
    try {
      response = await fetch(MCP_URL, {
        method: "POST",
        headers,
        body: JSON.stringify(message),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      return null;
    }
    if (!response.ok) {
      console.info(`[LaunchGood MCP] ${String(message.method)} returned ${response.status}`);
      return null;
    }
    sessionId = response.headers.get("mcp-session-id") ?? sessionId;
    const body = await response.text();
    if (expectedId === null || !body) return null;
    return parseMcpMessage(body, response.headers.get("content-type"), expectedId);
  };

  const initialized = await send({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {
      protocolVersion,
      capabilities: {},
      clientInfo: { name: "Quboor", version: "1.0.0" },
    },
  }, 1);
  if (!isRecord(initialized) || !isRecord(initialized.result)) return null;
  if (typeof initialized.result.protocolVersion === "string") {
    protocolVersion = initialized.result.protocolVersion;
  }

  await send({ jsonrpc: "2.0", method: "notifications/initialized" }, null);
  const listed = await send({
    jsonrpc: "2.0",
    id: 2,
    method: "tools/list",
    params: {},
  }, 2);
  if (!isRecord(listed) || !isRecord(listed.result) || !Array.isArray(listed.result.tools)) return null;
  const contentTool = listed.result.tools.find((tool) => isRecord(tool) && tool.name === "get_campaign_content");
  if (!isRecord(contentTool)) return null;

  const inputSchema = isRecord(contentTool.inputSchema) ? contentTool.inputSchema : {};
  const properties = isRecord(inputSchema.properties) ? inputSchema.properties : {};
  const required = Array.isArray(inputSchema.required)
    ? inputSchema.required.filter((name): name is string => typeof name === "string")
    : Object.keys(properties);
  const campaignPage = new URL(campaignUrl);
  const slug = campaignPage.pathname.split("/").filter(Boolean).at(-1) ?? "";
  const args: Record<string, unknown> = {};

  for (const name of required) {
    const normalized = name.toLowerCase();
    const property = properties[name];
    const propertyType = isRecord(property) ? property.type : null;
    if (normalized.includes("url") || normalized.includes("link")) {
      args[name] = campaignUrl;
    } else if (normalized.includes("slug")) {
      args[name] = slug;
    } else if (normalized === "id" || normalized.endsWith("_id") || normalized.endsWith("id")) {
      args[name] = propertyType === "integer" || propertyType === "number" ? Number(id) : id;
    } else {
      return null;
    }
  }

  const called = await send({
    jsonrpc: "2.0",
    id: 3,
    method: "tools/call",
    params: { name: "get_campaign_content", arguments: args },
  }, 3);
  const content = extractMcpCampaignContent(called);
  return content ? Array.from(content).slice(0, 10_000).join("") : null;
}

export async function searchLaunchGoodCampaigns(query: string): Promise<LaunchGoodCampaignResult[]> {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const cachedSearch = searchCache.get(normalizedQuery);
  if (cachedSearch && cachedSearch.expiresAt > Date.now()) return cachedSearch.campaigns;

  let accessToken = await requestAccessToken();
  let response = await fetchCampaigns(query, accessToken);

  if (response.status === 401) {
    tokenCache.delete("launchgood-api");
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
      country: campaign.country ?? null,
      tagline: campaign.tagline,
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
    tokenCache.delete("launchgood-api");
    accessToken = await requestAccessToken(true);
    response = await fetchCampaignDetails(id, accessToken);
  }
  if (!response.ok) throw new LaunchGoodRequestError();

  const parsed = parseUpstreamCampaignDetails(await readResponseJson(response));
  if (!parsed) throw new LaunchGoodRequestError();

  let mcpContent: string | null = null;
  try {
    const mcpToken = await requestAccessToken(false, MCP_RESOURCE);
    mcpContent = await getMcpCampaignContent(id, parsed.url, mcpToken);
  } catch {
    // Keep the REST-provided summary when MCP OAuth is unavailable.
  }
  const description = mcpContent ?? parsed.description;
  const descriptionChars = description ? Array.from(description) : [];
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
