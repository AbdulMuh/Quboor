import type { Memorial } from "@workspace/api-client-react";

export const DUA = {
  male: {
    arabic:
      "اللَّهُمَّ اغْفِرْ لَهُ وَارْحَمْهُ، وَعَافِهِ وَاعْفُ عَنْهُ، وَأَكْرِمْ نُزُلَهُ، وَوَسِّعْ مُدْخَلَهُ، وَنَقِّهِ مِنَ الْخَطَايَا كَمَا يُنَقَّى الثَّوْبُ الْأَبْيَضُ مِنَ الدَّنَسِ",
    translit:
      "Allahumma-ghfir lahu warhamhu, wa 'afihi wa'fu 'anhu, wa akrim nuzulahu, wa wassi' mudkhalahu, wa naqqihi minal-khataya kama yunaqqath-thawbul-abyadu minad-danas.",
    meaning:
      "O Allah, forgive him and have mercy upon him, pardon him and grant him peace, honor his resting place, widen his grave, and cleanse him of his sins as a white garment is cleansed of impurities.",
  },
  female: {
    arabic:
      "اللَّهُمَّ اغْفِرْ لَهَا وَارْحَمْهَا، وَعَافِهَا وَاعْفُ عَنْهَا، وَأَكْرِمْ نُزُلَهَا، وَوَسِّعْ مُدْخَلَهَا، وَنَقِّهَا مِنَ الْخَطَايَا كَمَا يُنَقَّى الثَّوْبُ الْأَبْيَضُ مِنَ الدَّنَسِ",
    translit:
      "Allahumma-ghfir laha warhamha, wa 'afiha wa'fu 'anha, wa akrim nuzulaha, wa wassi' mudkhalaha, wa naqqiha minal-khataya kama yunaqqath-thawbul-abyadu minad-danas.",
    meaning:
      "O Allah, forgive her and have mercy upon her, pardon her and grant her peace, honor her resting place, widen her grave, and cleanse her of her sins as a white garment is cleansed of impurities.",
  },
} as const;

export function getDeviceId(): string {
  const key = "quboor.deviceId";
  let id = localStorage.getItem(key);
  if (!id) {
    id =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `d-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    localStorage.setItem(key, id);
  }
  return id;
}

export const him = (p?: string) => (p === "female" ? "her" : "him");
export const his = (p?: string) => (p === "female" ? "her" : "his");

function yearOf(year: number | null | undefined, date: string | null | undefined) {
  if (year) return year;
  if (date) {
    const y = new Date(date).getFullYear();
    return Number.isNaN(y) ? null : y;
  }
  return null;
}

export function lifespan(m: Pick<Memorial, "birthYear" | "birthDate" | "passingYear" | "passingDate">) {
  const b = yearOf(m.birthYear, m.birthDate);
  const p = yearOf(m.passingYear, m.passingDate);
  if (!b && !p) return "";
  return `${b ?? "—"} – ${p ?? "—"}`;
}

export const fmt = (n: number | null | undefined) => (n ?? 0).toLocaleString("en-US");

export function formatJanazah(value?: string | null) {
  if (!value || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(`${value}:00Z`);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  }).format(date);
}

/**
 * Turn-by-turn directions to a place, in the phone's own maps app: Apple Maps on
 * iPhone/iPad, Google Maps elsewhere (opens the app on Android). Both are https.
 */
export function directionsUrl(place: string) {
  const q = encodeURIComponent(place.trim());
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  const apple = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && typeof navigator !== "undefined" && navigator.maxTouchPoints > 1);
  return apple ? `https://maps.apple.com/?daddr=${q}` : `https://www.google.com/maps/dir/?api=1&destination=${q}`;
}

/** Second line under a page's name: life years, or the janazah time while that's all we have. */
export function pageDateLine(m: Pick<Memorial, "birthYear" | "birthDate" | "passingYear" | "passingDate" | "mode" | "janazahAt">) {
  const span = lifespan(m);
  if (span) return span;
  const janazah = m.mode === "funeral" ? formatJanazah(m.janazahAt) : null;
  return janazah ? `Janazah ${janazah}` : "";
}

export function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join("") || "Q"
  );
}

export function memorialPath(id: number) {
  return `/memorial/${id}`;
}

export function shareUrl(id: number) {
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  return `${window.location.origin}${base}/api/share/${id}`;
}

export function shareCardUrl(id: number) {
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  return `${base}/api/share/${id}/card.svg`;
}

export function shareCardPngUrl(id: number) {
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  return `${base}/api/share/${id}/card.png`;
}

export function memorialUrl(id: number) {
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  return `${window.location.origin}${base}/memorial/${id}`;
}

export function asset(path: string) {
  return `${import.meta.env.BASE_URL.replace(/\/$/, "")}/${path}`;
}
