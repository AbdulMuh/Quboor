import { useState } from "react";
import { Check, Copy, Download, ExternalLink, MessageCircle, Share2 } from "lucide-react";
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

export function SharePanel({ id, name, janazah }: { id: number; name: string; janazah?: ShareJanazah | null }) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const [cardFailed, setCardFailed] = useState(false);
  const link = shareUrl(id);
  const card = shareCardUrl(id);

  const message = shareMessage(name, link, janazah);

  const copyLink = async () => {
    track("share_tapped", { memorialId: id, source: "copy" });
    if (await copyText(link)) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } else {
      toast({ title: "Couldn't copy the link", description: "Press and hold the link below to copy it." });
    }
  };

  // The phone's share sheet (needs https). Falls back to WhatsApp, the main way families share.
  const share = async () => {
    track("share_tapped", { memorialId: id, source: "native" });
    if (window.isSecureContext && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: `${name} — Quboor`, text: message.replace(link, "").trim(), url: link });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    window.location.href = whatsAppUrl(message);
  };

  const downloadCard = async () => {
    try {
      const blob = await fetchCardPng(shareCardPngUrl(id));
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = `quboor-memorial-${id}-share.png`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch {
      toast({ title: "Couldn't download the share card", description: "Try again in a moment." });
    }
  };

  return (
    <div className="mt-8 w-full max-w-3xl rounded-3xl border border-border bg-card p-5 text-left shadow-sm sm:p-7" data-testid="panel-share-memorial">
      <div className="grid gap-6 md:grid-cols-[1.15fr_0.85fr] md:items-center">
        <div>
          <p className="text-[11px] uppercase tracking-[0.25em] text-accent">Share with family and friends</p>
          <h3 className="mt-2 font-display text-2xl text-primary">A link they can open anywhere</h3>
          <p className="mt-2 text-sm text-muted-foreground">The link opens the memorial directly. Its preview includes a QR share card.</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <a
              href={whatsAppUrl(message)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => track("share_tapped", { memorialId: id, source: "whatsapp" })}
              className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm text-primary-foreground"
              data-testid="link-share-whatsapp"
            >
              <MessageCircle className="h-4 w-4" /> WhatsApp
            </a>
            <button onClick={share} className="inline-flex items-center gap-2 rounded-full border border-border px-5 py-2.5 text-sm" data-testid="button-share-native">
              <Share2 className="h-4 w-4" /> Share
            </button>
            <button onClick={copyLink} className="inline-flex items-center gap-2 rounded-full border border-border px-5 py-2.5 text-sm" data-testid="button-copy-link">
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? "Copied" : "Copy link"}
            </button>
            <button onClick={downloadCard} className="inline-flex items-center gap-2 rounded-full border border-border px-5 py-2.5 text-sm" data-testid="button-download-share-card">
              <Download className="h-4 w-4" /> Download card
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
