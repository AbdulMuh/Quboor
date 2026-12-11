import { useState } from "react";
import { Check, Copy, Download, ExternalLink, Share2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { memorialUrl, shareCardUrl, shareUrl } from "@/lib/quboor";

async function renderCardPng(url: string): Promise<Blob> {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Share card unavailable");
  const svg = await response.text();
  const objectUrl = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const image = new Image();
    image.src = objectUrl;
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("Share card could not be rendered"));
    });

    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 630;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is unavailable");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!png) throw new Error("Share card could not be exported");
    return png;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function SharePanel({ id, name }: { id: number; name: string }) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const [cardFailed, setCardFailed] = useState(false);
  const link = shareUrl(id);
  const card = shareCardUrl(id);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast({ title: "Couldn't copy the link", description: "Open the share link and copy it from the address bar." });
    }
  };

  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${name} — Quboor`,
          text: `Visit ${name}'s memorial and make dua.`,
          url: link,
        });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    await copyLink();
  };

  const downloadCard = async () => {
    try {
      const blob = await renderCardPng(card);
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
            <button onClick={share} className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm text-primary-foreground" data-testid="button-share-native">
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
      <p className="mt-4 break-all border-t border-border pt-4 text-xs text-muted-foreground" data-testid="text-share-url">{link}</p>
    </div>
  );
}
