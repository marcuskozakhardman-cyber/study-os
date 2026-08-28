// Prepare stored note files for sending to the server-side AI.
//
// Images are downscaled to a bounded JPEG. PDFs are rendered page-by-page to
// images using pdf.js, because a vision model accepts images — not PDF
// containers. Everything is capped so a single request stays within the
// serverless-function payload limit; anything beyond the cap is skipped and
// reported so the UI can tell you.

import type { NoteFile } from '../types';
import { getFileBlob } from '../storage/store';

export interface PreparedImage {
  name: string;
  mime: string;
  dataUrl: string;
}

export interface PreparedImagesResult {
  images: PreparedImage[];
  skippedPdfPages: number;
}

const MAX_DIM = 1568;
const PDF_MAX_DIM = 1400;
const QUALITY = 0.82;
const PDF_QUALITY = 0.78;
const MAX_IMAGES = 8;
const MAX_PDF_PAGES = 8;

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image decode failed'));
    img.src = src;
  });
}

async function downscale(dataUrl: string): Promise<string> {
  try {
    const img = await loadImage(dataUrl);
    const { width: w, height: h } = img;
    if (w <= MAX_DIM && h <= MAX_DIM) return dataUrl;
    const scale = Math.min(MAX_DIM / w, MAX_DIM / h);
    const width = Math.round(w * scale);
    const height = Math.round(h * scale);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return dataUrl;
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', QUALITY);
  } catch {
    return dataUrl; // decode failed — send the original and let the server decide
  }
}

/** Render a PDF's first pages to JPEG data URLs using pdf.js (lazy-loaded). */
async function renderPdfToImages(blob: Blob, name: string): Promise<PreparedImage[]> {
  const [pdfjs, workerMod] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = workerMod.default;

  const data = new Uint8Array(await blob.arrayBuffer());
  const doc = await pdfjs.getDocument({ data }).promise;
  const out: PreparedImage[] = [];

  try {
    const pageCount = Math.min(doc.numPages, MAX_PDF_PAGES);
    for (let i = 1; i <= pageCount; i++) {
      const page = await doc.getPage(i);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(PDF_MAX_DIM / base.width, 2.5);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;
      await page.render({ canvasContext: ctx, viewport }).promise;
      out.push({
        name: `${name} (page ${i})`,
        mime: 'image/jpeg',
        dataUrl: canvas.toDataURL('image/jpeg', PDF_QUALITY),
      });
    }
  } finally {
    await doc.destroy().catch(() => undefined);
  }

  return out;
}

export async function prepareImages(files: NoteFile[]): Promise<PreparedImagesResult> {
  const images: PreparedImage[] = [];
  let skippedPdfPages = 0;

  for (const f of files) {
    if (images.length >= MAX_IMAGES) break;
    try {
      const blob = await getFileBlob(f.id);
      if (!blob) continue;

      if (f.kind === 'pdf') {
        const rendered = await renderPdfToImages(blob, f.name);
        const room = MAX_IMAGES - images.length;
        images.push(...rendered.slice(0, room));
        skippedPdfPages += Math.max(0, rendered.length - room);
      } else if (f.kind === 'image') {
        const dataUrl = await downscale(await blobToDataUrl(blob));
        images.push({ name: f.name, mime: 'image/jpeg', dataUrl });
      }
      // 'other' kinds are ignored
    } catch (e) {
      console.error('[study-os] image prepare failed:', f.name, e);
    }
  }

  return { images, skippedPdfPages };
}
