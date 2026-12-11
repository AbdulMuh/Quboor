import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Resvg } from "@resvg/resvg-js";

/**
 * Server-side SVG → PNG for the share card. The server has no reliable system
 * fonts (Replit containers), so the card's fonts ship with the API in
 * `artifacts/api-server/assets/fonts` (SIL Open Font License, see OFL-*.txt):
 * EB Garamond (headings), Nunito (body), Amiri (Arabic names; glyph fallback).
 */
const FONT_FILES = ["EBGaramond.ttf", "Nunito.ttf", "Amiri-Regular.ttf"];

function findFontDir(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  // Bundled: dist/index.mjs → ../assets/fonts. Source: src/lib → ../../assets/fonts.
  const candidates = [
    path.resolve(here, "../assets/fonts"),
    path.resolve(here, "../../assets/fonts"),
  ];
  return candidates.find((dir) => existsSync(path.join(dir, FONT_FILES[0]))) ?? candidates[0];
}

let fontFiles: string[] | undefined;

function getFontFiles(): string[] {
  if (!fontFiles) {
    const dir = findFontDir();
    fontFiles = FONT_FILES.map((file) => path.join(dir, file)).filter((file) => existsSync(file));
  }
  return fontFiles;
}

export function renderSvgToPng(svg: string): Buffer {
  const resvg = new Resvg(svg, {
    fitTo: { mode: "width", value: 1200 },
    font: {
      fontFiles: getFontFiles(),
      loadSystemFonts: false,
      defaultFontFamily: "Nunito",
      serifFamily: "EB Garamond",
      sansSerifFamily: "Nunito",
    },
  });
  return resvg.render().asPng();
}
