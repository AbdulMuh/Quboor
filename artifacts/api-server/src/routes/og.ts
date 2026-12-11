import { Router, type IRouter, type Request } from "express";
import { eq } from "drizzle-orm";
import { db, memorialsTable, type MemorialRow } from "@workspace/db";

const router: IRouter = Router();

/**
 * Link-preview + share URL for a memorial:   GET /api/og/memorial/:id
 *
 * The web app is a single-page app whose index.html carries one generic set of
 * Open Graph tags. WhatsApp, iMessage etc. don't run JavaScript, so every shared
 * link would preview as plain "Quboor". This endpoint serves per-page tags (name,
 * photo, janazah time) and forwards real visitors on to the page. The share card's
 * QR code and short link should point HERE.
 *
 * Set PUBLIC_BASE_URL (e.g. https://quboor.example.com) if the Host header is not
 * the public address.
 */

const esc = (v: string): string =>
  v
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

function publicOrigin(req: Request): string {
  const fromEnv = process.env.PUBLIC_BASE_URL?.trim().replace(/\/+$/, "");
  if (fromEnv) return fromEnv;
  return `${req.protocol}://${req.get("host")}`;
}

function formatJanazah(m: MemorialRow): string | null {
  if (!m.janazahAt) return null;
  const opts: Intl.DateTimeFormatOptions = {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  };
  try {
    return new Intl.DateTimeFormat("en-US", { ...opts, timeZone: m.janazahTimezone || "UTC" }).format(
      m.janazahAt,
    );
  } catch {
    return new Intl.DateTimeFormat("en-US", { ...opts, timeZone: "UTC" }).format(m.janazahAt);
  }
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

function page(o: { title: string; description: string; url: string; image: string; noindex: boolean }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${esc(o.title)}</title>
<meta name="viewport" content="width=device-width, initial-scale=1" />
${o.noindex ? '<meta name="robots" content="noindex, nofollow" />' : ""}
<meta name="description" content="${esc(o.description)}" />
<link rel="canonical" href="${esc(o.url)}" />
<meta property="og:site_name" content="Quboor" />
<meta property="og:type" content="website" />
<meta property="og:title" content="${esc(o.title)}" />
<meta property="og:description" content="${esc(o.description)}" />
<meta property="og:url" content="${esc(o.url)}" />
<meta property="og:image" content="${esc(o.image)}" />
<meta name="twitter:card" content="summary" />
<meta name="twitter:title" content="${esc(o.title)}" />
<meta name="twitter:description" content="${esc(o.description)}" />
<meta name="twitter:image" content="${esc(o.image)}" />
<meta http-equiv="refresh" content="0;url=${esc(o.url)}" />
</head>
<body>
<p><a href="${esc(o.url)}">Open this page on Quboor</a></p>
<script>location.replace(${JSON.stringify(o.url).replace(/</g, "\\u003c")});</script>
</body>
</html>`;
}

router.get("/og/memorial/:id", async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  const origin = publicOrigin(req);
  const fallbackImage = `${origin}/courtyard.jpg`;

  res.type("html");
  res.setHeader("Cache-Control", "public, max-age=60");

  const [m] =
    Number.isInteger(id) && id > 0
      ? await db.select().from(memorialsTable).where(eq(memorialsTable.id, id))
      : [];

  // Unknown, draft and pending pages get a generic card and reveal nothing.
  if (!m || m.status !== "published") {
    res.status(m ? 200 : 404).send(
      page({
        title: "Quboor",
        description: "A quiet place to remember those we have lost, and to make dua for them.",
        url: origin,
        image: fallbackImage,
        noindex: true,
      }),
    );
    return;
  }

  const url = `${origin}/memorial/${m.id}`;
  const photo = m.photoUrl
    ? m.photoUrl.startsWith("http")
      ? m.photoUrl
      : `${origin}${m.photoUrl.startsWith("/") ? "" : "/"}${m.photoUrl}`
    : fallbackImage;

  let title: string;
  let description: string;
  if (m.mode === "funeral") {
    const when = formatJanazah(m);
    title = `Janazah of ${m.fullName}`;
    const parts = [when ? `Janazah: ${when}` : null, m.janazahLocationName].filter(Boolean);
    description = parts.length
      ? clip(`${parts.join(" · ")}. Open for the latest details.`, 200)
      : "Open for the latest janazah details.";
  } else {
    const her = m.pronoun === "female";
    title = `In memory of ${m.fullName}`;
    description = clip(
      m.tribute?.trim() || `Make dua for ${her ? "her" : "him"} and give in ${her ? "her" : "his"} name.`,
      200,
    );
  }

  res.send(page({ title, description, url, image: photo, noindex: m.hiddenFromSearch }));
});

export default router;
