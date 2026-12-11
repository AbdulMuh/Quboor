import { useEffect, useState } from "react";
import { Check, Copy, Download, ExternalLink, Loader2, MessageCircle, Share2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { formatJanazah, memorialUrl, shareCardPngUrl, shareCardUrl, shareUrl } from "@/lib/quboor";
import { track } from "@/lib/track";

/** Funeral-mode details for the message text. Omit (or null) for memorial pages. */
export interface ShareJanazah {
  at: string | null;
  location: string | null;
}

/**
 * The text people forward. For funeral pages it carries the janazah time and
 * place, so the message is useful even before anyone opens the link.
 */
function shareMessage(name: string, link: string, janazah?: ShareJanazah | null): string {
  const time = janazah ? formatJanazah(janazah.at) : null;
  const place = janazah?.location?.trim() || null;
  if (janazah && (time || place)) {
    return [`Janazah for ${name}`, [time, place].filter(Boolean).join(" · "), "", `Details and duas: ${link}`].join("\n");
  }
  return `Please remember ${name} in your duas.\n${link}`;
}

/** wa.me opens the WhatsApp app on phones and WhatsApp Web on desktop. Plain link: works on http too. */
function whatsAppUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/** Clipboard API needs a secure context (https); fall back to execCommand on http (e.g. LAN testing). */
async function copyText(text: string): Promise<boolean> {
  if (window.isSecureContext && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through
    }
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    area.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

// The server renders the PNG (fonts and photo included), so the download
// matches the link-preview image exactly.
async function fetchCardPng(url: string): Promise<Blob> {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Share card unavailable");
  return response.blob();
}

function cardFileName(name: string, id: number): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  return `quboor-${slug || "memorial"}-${id}.png`;
}

function saveBlob(blob: Blob, fileName: string) {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 4000);
}

export function SharePanel({
  id,
  name,
  janazah,
  version,
}: {
  id: number;
  name: string;
  janazah?: ShareJanazah | null;
  /** Changes when the page changes (e.g. updatedAt), so a mode switch fetches a fresh card. */
  version?: string | number;
}) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const [cardFailed, setCardFailed] = useState(false);
  // The PNG card (with QR) is what families forward. Fetched up front: iOS only opens
  // the share sheet straight from a tap, so there's no time to download it on click.
  const [cardFile, setCardFile] = useState<File | null>(null);
  const [cardLoading, setCardLoading] = useState(true);
  const link = shareUrl(id);
  const card = version !== undefined ? `${shareCardUrl(id)}?v=${encodeURIComponent(String(version))}` : shareCardUrl(id);
  const message = shareMessage(name, link, janazah);

  useEffect(() => {
    let cancelled = false;
    setCardLoading(true);
    setCardFile(null);
    const url = version !== undefined ? `${shareCardPngUrl(id)}?v=${encodeURIComponent(String(version))}` : shareCardPngUrl(id);
    fetchCardPng(url)
      .then((blob) => {
        if (!cancelled) setCardFile(new File([blob], cardFileName(name, id), { type: "image/png" }));
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setCardLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // The card only changes with the page; name changes while typing shouldn't refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, version]);

  const canShareCard =
    !!cardFile &&
    window.isSecureContext &&
    typeof navigator.share === "function" &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [cardFile] });

  const copyLink = async () => {
    track("share_tapped", { memorialId: id, source: "copy" });
    if (await copyText(link)) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } else {
      toast({ title: "Couldn't copy the link", description: "Press and hold the link below to copy it." });
    }
  };

  const saveCard = async () => {
    try {
      const file = cardFile ?? new File([await fetchCardPng(shareCardPngUrl(id))], cardFileName(name, id), { type: "image/png" });
      saveBlob(file, file.name);
      return true;
    } catch {
      toast({ title: "Couldn't save the card", description: "Try again in a moment." });
      return false;
    }
  };

  // Primary action: send the card image itself, with the message and link as its caption.
  const shareCard = async () => {
    if (canShareCard && cardFile) {
      track("share_tapped", { memorialId: id, source: "card" });
      try {
        // Called directly from the tap (no await before it) so iOS allows the share sheet.
        await navigator.share({ files: [cardFile], text: message, title: `${name} — Quboor` });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        // Some apps reject image + text together; fall through to save + WhatsApp.
      }
    } else {
      track("share_tapped", { memorialId: id, source: "card_fallback" });
    }
    // No file sharing here (desktop, or http while testing): save the card and open
    // WhatsApp with the message, so the card can be attached there.
    if (await saveCard()) {
      toast({ title: "Card saved", description: "Attach it in WhatsApp with the message we've opened for you." });
    }
    window.open(whatsAppUrl(message), "_blank", "noopener,noreferrer");
  };

  return (
    <div className="mt-8 w-full max-w-3xl rounded-3xl border border-border bg-card p-5 text-left shadow-sm sm:p-7" data-testid="panel-share-memorial">
      <div className="grid gap-6 md:grid-cols-[1.15fr_0.85fr] md:items-center">
        <div>
          <p className="text-[11px] uppercase tracking-[0.25em] text-accent">Share with family and friends</p>
          <h3 className="mt-2 font-display text-2xl text-primary">Send the card</h3>
          <p className="mt-2 text-sm text-muted-foreground">
            The card carries {janazah ? "the janazah details and " : ""}a QR code to this page. Send it on WhatsApp with its link, so anyone can scan it or tap through.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <button
              onClick={shareCard}
              disabled={cardLoading}
              className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm text-primary-foreground disabled:opacity-60"
              data-testid="button-share-card"
            >
              {cardLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4" />}
              {cardLoading ? "Preparing card…" : "Share card"}
            </button>
            <a
              href={whatsAppUrl(message)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => track("share_tapped", { memorialId: id, source: "whatsapp" })}
              className="inline-flex items-center gap-2 rounded-full border border-border px-5 py-2.5 text-sm"
              data-testid="link-share-whatsapp"
            >
              <MessageCircle className="h-4 w-4" /> WhatsApp message
            </a>
            <button onClick={copyLink} className="inline-flex items-center gap-2 rounded-full border border-border px-5 py-2.5 text-sm" data-testid="button-copy-link">
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? "Copied" : "Copy link"}
            </button>
            <button
              onClick={() => {
                track("share_tapped", { memorialId: id, source: "save_card" });
                void saveCard();
              }}
              className="inline-flex items-center gap-2 rounded-full border border-border px-5 py-2.5 text-sm"
              data-testid="button-download-share-card"
            >
              <Download className="h-4 w-4" /> Save card
            </button>
          </div>
          <a href={memorialUrl(id)} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-1.5 text-sm text-primary underline underline-offset-4" data-testid="link-open-memorial">
            Open the public page <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
        <div className="overflow-hidden rounded-2xl border border-border bg-background" data-testid="preview-share-card">
          {cardFailed ? (
            <div className="grid aspect-[1200/630] place-items-center px-6 text-center text-sm text-muted-foreground">
              The QR card couldn't load. You can still share the page link.
            </div>
          ) : (
            <img
              src={card}
              alt={`QR share card for ${name}'s memorial`}
              className="block aspect-[1200/630] w-full object-contain"
              onError={() => setCardFailed(true)}
              data-testid="img-share-card"
            />
          )}
        </div>
      </div>
      <p className="mt-4 select-all break-all border-t border-border pt-4 text-xs text-muted-foreground" data-testid="text-share-url">{link}</p>
    </div>
  );
}
