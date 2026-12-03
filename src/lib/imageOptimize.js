/**
 * src/lib/imageOptimize.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Shared image optimizer used by upload routes.
 *
 * WHY: Phones upload 3024×3024 / 3–5 MB JPEGs that the storefront renders at
 * 300–400 px. Bytes we never show crush LCP and bandwidth. We clamp dimensions
 * and re-encode while KEEPING the original file extension so URLs, DB rows,
 * and API responses stay byte-compatible with existing clients.
 *
 * Pure performance layer — no UI, no business logic, no response shape change.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import sharp from 'sharp';

const MAX_IMAGE_DIMENSION = 1600;   // px on the longest side
const JPEG_QUALITY        = 82;
const WEBP_QUALITY        = 82;
const AVIF_QUALITY        = 60;
const PNG_COMPRESSION     = 9;

/**
 * Resize (fit inside MAX_IMAGE_DIMENSION) + re-encode the buffer in its
 * original format. GIF / SVG are returned untouched — sharp cannot safely
 * round-trip animations or vector graphics.
 *
 * Never throws: on any failure returns the original buffer so an upload is
 * never blocked by an optimizer hiccup.
 *
 * @param {Buffer} buffer   original file bytes
 * @param {string} filename original file name (used only to detect extension)
 * @returns {Promise<Buffer>}
 */
export async function optimizeImageBuffer(buffer, filename) {
  const ext = (filename.split('.').pop() || '').toLowerCase();
  if (ext === 'gif' || ext === 'svg') return buffer;

  try {
    // animated: true preserves all frames in animated WebP inputs.
    // For static images it has no effect on output or performance.
    const pipeline = sharp(buffer, { failOn: 'none', animated: true })
      .rotate() // honour EXIF orientation then strip it
      .resize({
        width:  MAX_IMAGE_DIMENSION,
        height: MAX_IMAGE_DIMENSION,
        fit: 'inside',
        withoutEnlargement: true,
      });

    switch (ext) {
      case 'png':
        return await pipeline.png({ compressionLevel: PNG_COMPRESSION, palette: true }).toBuffer();
      case 'webp':
        return await pipeline.webp({ quality: WEBP_QUALITY }).toBuffer();
      case 'avif':
        return await pipeline.avif({ quality: AVIF_QUALITY }).toBuffer();
      case 'jpg':
      case 'jpeg':
      default:
        return await pipeline.jpeg({ quality: JPEG_QUALITY, mozjpeg: true }).toBuffer();
    }
  } catch (err) {
    console.warn('[imageOptimize] skipped:', err.message);
    return buffer;
  }
}

// ── Landing-page profile ─────────────────────────────────────────────────────
// Landing Page Builder uploads are the page itself (often very TALL sales images shown edge-to-edge in a
// 480 px column on 2–3× screens). The storefront clamp above (1600 px on the LONGEST side + palette PNG)
// shrank a 1080×6000 image to ~288×1600 and blurred it. This profile, used only by the Builder:
//   • keeps the uploaded original byte-for-byte when it is already web-sized and needs no watermark;
//   • otherwise resizes by WIDTH only (never the height, never enlarging) and encodes ONCE at high quality:
//     JPEG 90 with full chroma (4:4:4, crisp text / edges), WebP 90, AVIF 70, PNG lossless (no palette);
//   • keeps the original colour profile (no washed-out wide-gamut photos);
//   • applies an optional overlay (the store watermark) on a LOSSLESS intermediate, so the image is
//     compressed once — not optimizer + watermark re-encode;
//   • leaves GIF / SVG / animated images to the previous behaviour (no frame or vector loss).
// Never throws: on any failure the previous pipeline result is returned.
export const LANDING_IMAGE = Object.freeze({
  maxWidth: 1600,          // ≥ 480 px column × 3 DPR (phones) — no visible loss, no oversized downloads
  jpegQuality: 90,
  webpQuality: 90,
  avifQuality: 70,
});

function encodeLanding(img, ext) {
  switch (ext) {
    case 'png':
      return img.png({ compressionLevel: 9, adaptiveFiltering: true }).toBuffer(); // lossless, no palette
    case 'webp':
      return img.webp({ quality: LANDING_IMAGE.webpQuality, smartSubsample: true }).toBuffer();
    case 'avif':
      return img.avif({ quality: LANDING_IMAGE.avifQuality }).toBuffer();
    case 'jpg':
    case 'jpeg':
    default:
      return img.jpeg({ quality: LANDING_IMAGE.jpegQuality, mozjpeg: true, chromaSubsampling: '4:4:4' }).toBuffer();
  }
}

/**
 * Landing-page image: the original when possible, else one high-quality width-only pass.
 * @param {Buffer} buffer   original file bytes
 * @param {string} filename original name (extension decides the output format, as before)
 * @param {{ overlay?: (buf: Buffer) => Promise<Buffer> }} [opts]  e.g. the watermark
 * @returns {Promise<Buffer>}
 */
export async function optimizeLandingImage(buffer, filename, { overlay = null } = {}) {
  const ext = (String(filename).split('.').pop() || '').toLowerCase();
  const previous = async () => {
    const out = await optimizeImageBuffer(buffer, filename);
    return overlay ? overlay(out).catch(() => out) : out;
  };
  if (ext === 'gif' || ext === 'svg') return previous();
  try {
    const meta = await sharp(buffer, { failOn: 'none' }).metadata();
    if ((meta.pages || 1) > 1) return previous();                  // animated: keep the old, frame-safe path
    const needsResize = (meta.width || 0) > LANDING_IMAGE.maxWidth;
    if (!needsResize && !overlay) return buffer;                    // the original, untouched
    let img = sharp(buffer, { failOn: 'none' }).rotate().keepIccProfile();
    if (needsResize) img = img.resize({ width: LANDING_IMAGE.maxWidth, withoutEnlargement: true });
    if (overlay) {
      const lossless = await img.png({ compressionLevel: 1 }).toBuffer();
      img = sharp(await overlay(lossless), { failOn: 'none' }).keepIccProfile();
    }
    return await encodeLanding(img, ext);
  } catch (err) {
    console.warn('[imageOptimize] landing profile skipped:', err.message);
    return previous();
  }
}
