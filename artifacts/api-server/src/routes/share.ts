import { Router, type IRouter, type Request } from "express";
import { and, eq } from "drizzle-orm";
import QRCode from "qrcode";
import { db, memorialsTable } from "@workspace/db";
import {
  GetMemorialShareCardParams,
  GetMemorialSharePageParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;",
  })[char] ?? char);
}

function requestOrigin(req: Request): string {
  const host = (req.get("x-forwarded-host") ?? req.get("host") ?? "localhost")
    .split(",")[0]
    .trim();
  const protocol = (req.get("x-forwarded-proto") ?? req.protocol)
    .split(",")[0]
    .trim();
  try {
    return new URL(`${protocol}://${host}`).origin;
  } catch {
    return "http://localhost";
  }
}

function publicUrl(req: Request, path: string): string {
  return new URL(path, requestOrigin(req)).toString();
}

function formatJanazahAt(value: string | null): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(`${value}:00Z`);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  }).format(date);
}

async function findPublishedMemorial(id: number) {
  const [row] = await db
    .select()
    .from(memorialsTable)
    .where(and(eq(memorialsTable.id, id), eq(memorialsTable.status, "published")));
  return row;
}

async function shareCardSvg(req: Request, id: number): Promise<string | null> {
  const row = await findPublishedMemorial(id);
  if (!row) return null;

  const memorialUrl = publicUrl(req, `/memorial/${row.id}`);
  const name = escapeHtml(row.fullName);
  const tribute = escapeHtml(row.tribute?.trim() || "Remember them in your duas.");
  const janazahDate = row.mode === "funeral" ? formatJanazahAt(row.janazahAt) : null;
  const janazahLocation = row.mode === "funeral" ? row.janazahLocationName?.trim() ?? "" : "";
  const janazahDateLine = janazahDate ? escapeHtml(`Janazah · ${janazahDate}`) : "";
  const janazahLocationLine = janazahLocation
    ? escapeHtml(janazahLocation.length > 48 ? `${janazahLocation.slice(0, 45)}…` : janazahLocation)
    : "";
  const qrSvg = await QRCode.toString(memorialUrl, {
    type: "svg",
    errorCorrectionLevel: "M",
    margin: 1,
    width: 240,
    color: { dark: "#1F3A36", light: "#FDFCF7" },
  });
  const viewBox = qrSvg.match(/viewBox="([^"]+)"/)?.[1] ?? "0 0 33 33";
  const qrContents = qrSvg.replace(/^<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
  const qr = `<svg x="860" y="178" width="240" height="240" viewBox="${viewBox}">${qrContents}</svg>`;
  const origin = requestOrigin(req);
  let portrait = "";
  if (row.photoUrl) {
    try {
      const photo = new URL(row.photoUrl, origin);
      if (photo.origin === origin) {
        portrait = `<image href="${escapeHtml(photo.toString())}" x="100" y="188" width="260" height="260" preserveAspectRatio="xMidYMid slice" clip-path="url(#portrait-clip)"/>`;
      }
    } catch {
      portrait = "";
    }
  }

  const initials = escapeHtml(
    row.fullName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0] ?? "").join("").toUpperCase() || "Q",
  );

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-labelledby="title description">
  <title id="title">${name} — Quboor memorial</title>
  <desc id="description">${tribute}</desc>
  <rect width="1200" height="630" rx="28" fill="#F6F3EC"/>
  <path d="M0 0h1200v20H0z" fill="#1F3A36"/>
  <text x="100" y="105" fill="#6B5320" font-family="Georgia,serif" font-size="34">Quboor</text>
  <text x="100" y="160" fill="#5C7A6E" font-family="Arial,sans-serif" font-size="16" letter-spacing="4">IN LOVING MEMORY</text>
  <defs><clipPath id="portrait-clip"><circle cx="230" cy="318" r="130"/></clipPath></defs>
  <circle cx="230" cy="318" r="130" fill="#EDE6D9"/>
  ${portrait || `<text x="230" y="338" text-anchor="middle" fill="#1F3A36" font-family="Georgia,serif" font-size="76">${initials}</text>`}
  <text x="430" y="270" fill="#1F3A36" font-family="Georgia,serif" font-size="54">${name}</text>
  <text x="430" y="330" fill="#5C7A6E" font-family="Arial,sans-serif" font-size="24">${tribute}</text>
  ${janazahDateLine ? `<text x="430" y="380" fill="#1F3A36" font-family="Arial,sans-serif" font-size="18">${janazahDateLine}</text>` : ""}
  ${janazahLocationLine ? `<text x="430" y="405" fill="#1F3A36" font-family="Arial,sans-serif" font-size="17">${janazahLocationLine}</text>` : ""}
  <text x="430" y="450" fill="#5C7A6E" font-family="Arial,sans-serif" font-size="18">Pray for them. Give in their name.</text>
  <line x1="430" y1="475" x2="760" y2="475" stroke="#D9D1C3"/>
  <text x="430" y="510" fill="#1F3A36" font-family="Arial,sans-serif" font-size="17">Scan to visit the memorial</text>
  <rect x="838" y="156" width="284" height="284" rx="18" fill="#FDFCF7" stroke="#D9D1C3"/>
  ${qr}
  <text x="980" y="480" text-anchor="middle" fill="#5C7A6E" font-family="Arial,sans-serif" font-size="16">/memorial/${row.id}</text>
  <text x="100" y="574" fill="#5C7A6E" font-family="Arial,sans-serif" font-size="15">A quiet place to remember</text>
</svg>`;
}

router.get("/share/:id/card.svg", async (req, res): Promise<void> => {
  const params = GetMemorialShareCardParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Invalid memorial ID." });
    return;
  }

  const svg = await shareCardSvg(req, params.data.id);
  if (!svg) {
    res.status(404).json({ error: "Memorial not found." });
    return;
  }

  res
    .type("image/svg+xml")
    .set("Cache-Control", "public, max-age=300")
    .set("X-Content-Type-Options", "nosniff")
    .send(svg);
});

router.get("/share/:id", async (req, res): Promise<void> => {
  const params = GetMemorialSharePageParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Invalid memorial ID." });
    return;
  }

  const row = await findPublishedMemorial(params.data.id);
  if (!row) {
    res.status(404).json({ error: "Memorial not found." });
    return;
  }

  const destination = publicUrl(req, `/memorial/${row.id}`);
  const shareUrl = publicUrl(req, `/api/share/${row.id}`);
  const cardUrl = publicUrl(req, `/api/share/${row.id}/card.svg`);
  const title = `${row.fullName} — Quboor`;
  const janazahSummary = row.mode === "funeral"
    ? [formatJanazahAt(row.janazahAt), row.janazahLocationName?.trim()].filter(Boolean).join(" · ")
    : "";
  const description = [
    row.tribute?.trim() || `Visit ${row.fullName}'s memorial and make dua.`,
    janazahSummary && `Janazah: ${janazahSummary}`,
  ].filter(Boolean).join(" · ");
  const redirectScript = JSON.stringify(destination).replace(/</g, "\\u003c");
  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}">
    <meta name="robots" content="noindex, follow">
    <link rel="canonical" href="${escapeHtml(destination)}">
    <meta property="og:type" content="article">
    <meta property="og:title" content="${escapeHtml(title)}">
    <meta property="og:description" content="${escapeHtml(description)}">
    <meta property="og:url" content="${escapeHtml(shareUrl)}">
    <meta property="og:image" content="${escapeHtml(cardUrl)}">
    <meta property="og:image:type" content="image/svg+xml">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${escapeHtml(title)}">
    <meta name="twitter:description" content="${escapeHtml(description)}">
    <meta name="twitter:image" content="${escapeHtml(cardUrl)}">
    <meta http-equiv="refresh" content="1;url=${escapeHtml(destination)}">
  </head>
  <body>
    <p>Opening ${escapeHtml(row.fullName)}'s memorial… <a href="${escapeHtml(destination)}">Open it now</a></p>
    <script>window.location.replace(${redirectScript});</script>
  </body>
</html>`;

  res
    .type("html")
    .set("Cache-Control", "public, max-age=120")
    .set("X-Content-Type-Options", "nosniff")
    .send(html);
});

export default router;
