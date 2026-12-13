import { Router, type IRouter, type Request } from "express";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { and, eq } from "drizzle-orm";
import QRCode from "qrcode";
import { db, memorialsTable } from "@workspace/db";
import {
  GetMemorialShareCardParams,
  GetMemorialShareCardPngParams,
  GetMemorialSharePageParams,
} from "@workspace/api-zod";
import { renderSvgToPng } from "../lib/shareCardPng";
import { ObjectStorageService } from "../lib/objectStorage";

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

// The text column runs from x=430 to the QR panel at x≈820. SVG text does not
// wrap, so lines are sized and wrapped here using average glyph widths.
const TEXT_COLUMN_WIDTH = 380;

function wrapWords(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length <= maxChars || !current) {
      current = next;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  const kept = lines.slice(0, maxLines);
  if (lines.length > maxLines || kept.some((line) => line.length > maxChars)) {
    const last = kept.length - 1;
    const cut = kept[last].length > maxChars - 1 ? kept[last].slice(0, maxChars - 1) : kept[last];
    kept[last] = `${cut.trimEnd()}…`;
  }
  return kept;
}

/** Largest heading size whose wrapped name fits; two lines at most. */
function layoutName(name: string): { size: number; lines: string[] } {
  // EB Garamond averages ~0.5em per glyph for mixed-case names.
  for (const size of [54, 46, 40]) {
    const maxChars = Math.floor(TEXT_COLUMN_WIDTH / (size * 0.5));
    if (name.length <= maxChars) return { size, lines: [name] };
  }
  const size = 34;
  return { size, lines: wrapWords(name, Math.floor(TEXT_COLUMN_WIDTH / (size * 0.5)), 2) };
}

type MemorialRow = NonNullable<Awaited<ReturnType<typeof findPublishedMemorial>>>;

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const objectStorage = new ObjectStorageService();

/**
 * The PNG renderer cannot fetch URLs, so the photo is inlined as a data URI.
 * Only uploaded objects and the bundled demo portraits are read.
 */
async function photoDataUri(url: string): Promise<string | null> {
  const signal = AbortSignal.timeout(3000);
  return Promise.race([
    readPhotoDataUri(url, signal),
    new Promise<null>((resolve) => signal.addEventListener("abort", () => resolve(null), { once: true })),
  ]);
}

async function readPhotoDataUri(url: string, signal: AbortSignal): Promise<string | null> {
  try {
    const upload = /^\/api\/storage\/objects\/uploads\/([a-f0-9-]+)$/i.exec(url);
    const demo = /^\/images\/(memorial-(?:amina|yusuf|khadija|tariq)\.jpg)$/.exec(url);
    let bytes: Buffer;
    let type: string;
    if (upload && process.env.PRIVATE_OBJECT_DIR) {
      const file = await objectStorage.getObjectEntityFile(`/objects/uploads/${upload[1]}`);
      if (signal.aborted) return null;
      const response = await objectStorage.downloadObject(file);
      if (signal.aborted) {
        await response.body?.cancel();
        return null;
      }
      type = (response.headers.get("content-type") ?? "").split(";")[0].trim();
      const reader = response.body?.getReader();
      if (!reader) return null;
      const cancel = () => { void reader.cancel().catch(() => {}); };
      signal.addEventListener("abort", cancel, { once: true });
      const chunks: Buffer[] = [];
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(Buffer.from(value));
        }
      } finally {
        signal.removeEventListener("abort", cancel);
        reader.releaseLock();
      }
      if (signal.aborted) return null;
      bytes = Buffer.concat(chunks);
    } else if (upload) {
      bytes = await readFile(path.resolve(process.cwd(), "uploads", upload[1]), { signal });
      type = photoType(bytes);
    } else if (demo) {
      const here = path.dirname(fileURLToPath(import.meta.url));
      const candidates = [
        path.resolve(here, "../../quboor/public/images", demo[1]),
        path.resolve(here, "../../../quboor/public/images", demo[1]),
      ];
      bytes = await readFile(candidates[0], { signal }).catch(() => readFile(candidates[1], { signal }));
      type = "image/jpeg";
    } else {
      return null;
    }
    if (!/^image\/(jpeg|png|webp|gif)$/.test(type)) return null;
    if (bytes.length === 0 || bytes.length > MAX_PHOTO_BYTES) return null;
    return `data:${type};base64,${bytes.toString("base64")}`;
  } catch {
    return null;
  }
}

function photoType(bytes: Buffer): string {
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "image/jpeg";
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  if (["GIF87a", "GIF89a"].includes(bytes.toString("ascii", 0, 6))) return "image/gif";
  return "";
}

async function shareCardSvg(
  req: Request,
  id: number,
  opts: { inlinePhoto?: boolean; row?: MemorialRow } = {},
): Promise<string | null> {
  const row = opts.row ?? (await findPublishedMemorial(id));
  if (!row) return null;

  const memorialUrl = publicUrl(req, `/memorial/${row.id}`);
  const name = escapeHtml(row.fullName);
  const tribute = escapeHtml(row.tribute?.trim() || "Remember them in your duas.");
  const nameLayout = layoutName(row.fullName.trim());
  const janazahDate = row.mode === "funeral" ? formatJanazahAt(row.janazahAt) : null;
  const janazahLocation = row.mode === "funeral" ? row.janazahLocationName?.trim() ?? "" : "";
  const janazahDateLine = janazahDate ? escapeHtml(`Janazah · ${janazahDate}`) : "";
  const janazahLocationLine = janazahLocation
    ? escapeHtml(janazahLocation.length > 42 ? `${janazahLocation.slice(0, 41)}…` : janazahLocation)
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
  let portrait = "";
  if (row.photoUrl) {
    const allowed = /^\/api\/storage\/objects\/uploads\/[a-f0-9-]+$/i.test(row.photoUrl)
      || /^\/images\/memorial-(?:amina|yusuf|khadija|tariq)\.jpg$/.test(row.photoUrl);
    const href = allowed ? (opts.inlinePhoto ? await photoDataUri(row.photoUrl) : row.photoUrl) : null;
    if (href) {
      portrait = `<image href="${escapeHtml(href)}" x="100" y="188" width="260" height="260" preserveAspectRatio="xMidYMid slice" clip-path="url(#portrait-clip)"/>`;
    }
  }

  // Arabic script: one letter (two would join, and "ال" makes the second an alef).
  const nameParts = row.fullName.split(/\s+/).filter(Boolean);
  const initials = escapeHtml(
    (/[\u0600-\u06FF]/.test(row.fullName)
      ? (nameParts[0]?.[0] ?? "")
      : nameParts.slice(0, 2).map((part) => part[0] ?? "").join("").toUpperCase()) || "Q",
  );

  const serif = "'EB Garamond',Amiri,Georgia,serif";
  const sans = "Nunito,Amiri,Arial,sans-serif";
  const parts: string[] = [];
  let y = nameLayout.lines.length > 1 ? 240 : 270;
  nameLayout.lines.forEach((line, i) => {
    if (i > 0) y += Math.round(nameLayout.size * 1.1);
    parts.push(`<text x="430" y="${y}" fill="#1F3A36" font-family="${serif}" font-size="${nameLayout.size}">${escapeHtml(line)}</text>`);
  });
  // Funeral cards keep room for the janazah lines: one tribute line, not two.
  const tributeLines = wrapWords(
    row.tribute?.trim() || "Remember them in your duas.",
    Math.floor(TEXT_COLUMN_WIDTH / (22 * 0.5)),
    janazahDateLine || janazahLocationLine ? 1 : 2,
  );
  y += 52;
  tributeLines.forEach((line, i) => {
    if (i > 0) y += 30;
    parts.push(`<text x="430" y="${y}" fill="#5C7A6E" font-family="${sans}" font-size="22">${escapeHtml(line)}</text>`);
  });
  if (janazahDateLine) {
    y += 40;
    parts.push(`<text x="430" y="${y}" fill="#1F3A36" font-family="${sans}" font-size="18">${janazahDateLine}</text>`);
  }
  if (janazahLocationLine) {
    y += janazahDateLine ? 26 : 40;
    parts.push(`<text x="430" y="${y}" fill="#1F3A36" font-family="${sans}" font-size="17">${janazahLocationLine}</text>`);
  }
  const textColumn = parts.map((part) => `  ${part}`).join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-labelledby="title description">
  <title id="title">${name} — Quboor memorial</title>
  <desc id="description">${tribute}</desc>
  <rect width="1200" height="630" rx="28" fill="#F6F3EC"/>
  <path d="M0 0h1200v20H0z" fill="#1F3A36"/>
  <text x="100" y="105" fill="#6B5320" font-family="'EB Garamond',Amiri,Georgia,serif" font-size="34">Quboor</text>
  <text x="100" y="160" fill="#5C7A6E" font-family="Nunito,Amiri,Arial,sans-serif" font-size="16" letter-spacing="4">IN LOVING MEMORY</text>
  <defs><clipPath id="portrait-clip"><circle cx="230" cy="318" r="130"/></clipPath></defs>
  <circle cx="230" cy="318" r="130" fill="#EDE6D9"/>
  ${portrait || `<text x="230" y="338" text-anchor="middle" fill="#1F3A36" font-family="'EB Garamond',Amiri,Georgia,serif" font-size="76">${initials}</text>`}
${textColumn}
  <text x="430" y="450" fill="#5C7A6E" font-family="Nunito,Amiri,Arial,sans-serif" font-size="18">Pray for them. Give in their name.</text>
  <line x1="430" y1="475" x2="760" y2="475" stroke="#D9D1C3"/>
  <text x="430" y="510" fill="#1F3A36" font-family="Nunito,Amiri,Arial,sans-serif" font-size="17">Scan to visit the memorial</text>
  <rect x="838" y="156" width="284" height="284" rx="18" fill="#FDFCF7" stroke="#D9D1C3"/>
  ${qr}
  <text x="980" y="480" text-anchor="middle" fill="#5C7A6E" font-family="Nunito,Amiri,Arial,sans-serif" font-size="16">/memorial/${row.id}</text>
  <text x="100" y="574" fill="#5C7A6E" font-family="Nunito,Amiri,Arial,sans-serif" font-size="15">A quiet place to remember</text>
</svg>`;
}

// Rendered PNGs, keyed by page id + last update + origin. Small and in-memory:
// link scrapers (WhatsApp, iMessage, Slack) fetch the image once per share.
const pngCache = new Map<string, Buffer>();
const PNG_CACHE_MAX = 50;

// PNG version of the card: what link previews use (WhatsApp does not render SVG)
// and what the share panel downloads.
router.get("/share/:id/card.png", async (req, res): Promise<void> => {
  const params = GetMemorialShareCardPngParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Invalid memorial ID." });
    return;
  }

  const row = await findPublishedMemorial(params.data.id);
  if (!row) {
    res.status(404).json({ error: "Memorial not found." });
    return;
  }

  const key = `${row.id}:${row.updatedAt.getTime()}:${row.mode}:${requestOrigin(req)}`;
  let png = pngCache.get(key);
  if (!png) {
    const svg = await shareCardSvg(req, row.id, { inlinePhoto: true, row });
    if (!svg) {
      res.status(404).json({ error: "Memorial not found." });
      return;
    }
    try {
      png = renderSvgToPng(svg);
    } catch (err) {
      req.log.error({ err }, "Share card PNG render failed");
      res.status(500).json({ error: "Share card unavailable." });
      return;
    }
    if (pngCache.size >= PNG_CACHE_MAX) {
      const oldest = pngCache.keys().next().value;
      if (oldest !== undefined) pngCache.delete(oldest);
    }
    pngCache.set(key, png);
  }

  res
    .status(200)
    .type("image/png")
    .set("Cache-Control", "public, max-age=300")
    .send(png);
});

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
  const cardUrl = publicUrl(req, `/api/share/${row.id}/card.png`);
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
    <meta property="og:image:type" content="image/png">
    <meta property="og:image:alt" content="${escapeHtml(`QR share card for ${row.fullName}'s memorial`)}">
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
