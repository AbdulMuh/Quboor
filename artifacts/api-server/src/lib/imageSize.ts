/**
 * Pixel size of a JPEG, PNG, GIF or WebP from its header bytes, as a browser
 * displays it (JPEG EXIF orientations 5–8 swap width and height). Used to frame
 * the share-card photo exactly like the app's crop. Returns null when unsure.
 */
export function imageSize(b: Buffer): { width: number; height: number } | null {
  try {
    // PNG: IHDR right after the signature.
    if (b.length >= 24 && b.readUInt32BE(0) === 0x89504e47) {
      return ok(b.readUInt32BE(16), b.readUInt32BE(20));
    }
    // GIF
    if (b.length >= 10 && b.toString("ascii", 0, 3) === "GIF") {
      return ok(b.readUInt16LE(6), b.readUInt16LE(8));
    }
    // WebP
    if (b.length >= 30 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") {
      const chunk = b.toString("ascii", 12, 16);
      if (chunk === "VP8 ") return ok(b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff);
      if (chunk === "VP8L") {
        const bits = b.readUInt32LE(21);
        return ok((bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1);
      }
      if (chunk === "VP8X") return ok(b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1);
      return null;
    }
    // JPEG: walk markers to the first SOF; note the EXIF orientation on the way.
    if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
      let orientation = 1;
      let i = 2;
      while (i + 9 < b.length) {
        if (b[i] !== 0xff) return null;
        const marker = b[i + 1];
        if (marker === 0xff) { i += 1; continue; }
        const len = b.readUInt16BE(i + 2);
        if (marker === 0xe1 && b.toString("ascii", i + 4, i + 8) === "Exif") {
          orientation = exifOrientation(b, i + 10) ?? orientation;
        }
        const isSof = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
        if (isSof) {
          const h = b.readUInt16BE(i + 5);
          const w = b.readUInt16BE(i + 7);
          return orientation >= 5 && orientation <= 8 ? ok(h, w) : ok(w, h);
        }
        i += 2 + len;
      }
    }
  } catch {
    // Truncated or odd file: fall through.
  }
  return null;
}

function ok(width: number, height: number) {
  return width > 0 && height > 0 ? { width, height } : null;
}

/** Orientation tag (0x0112) from a TIFF header starting at `start`. */
function exifOrientation(b: Buffer, start: number): number | null {
  const le = b.toString("ascii", start, start + 2) === "II";
  const u16 = (o: number) => (le ? b.readUInt16LE(o) : b.readUInt16BE(o));
  const u32 = (o: number) => (le ? b.readUInt32LE(o) : b.readUInt32BE(o));
  const ifd = start + u32(start + 4);
  const count = u16(ifd);
  for (let n = 0; n < count; n++) {
    const entry = ifd + 2 + n * 12;
    if (u16(entry) === 0x0112) return u16(entry + 8);
  }
  return null;
}
