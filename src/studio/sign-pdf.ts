import { PAPER, SHEET, type Measure } from './sign-sheet';

// The station signs as a PDF, made on the device (nothing is uploaded). An iPhone needs it: a web page
// opened from the Home Screen can't print itself (window.print() does nothing there before iOS 27.3), but
// the share sheet prints a PDF. It also skips the date and address iPhones add to a printed web page.

let pen: CanvasRenderingContext2D | null = null;
/** Text sizes, from the device's own fonts. */
export const measureText: Measure = (text, font) => {
  pen ??= document.createElement('canvas').getContext('2d')!;
  pen.font = font;
  const m = pen.measureText(text);
  return { width: m.width, left: m.actualBoundingBoxLeft, right: m.actualBoundingBoxRight, ascent: m.actualBoundingBoxAscent, descent: m.actualBoundingBoxDescent };
};

/** One full-page JPEG per page, as a PDF. */
export function pdfOf(pages: { jpeg: Uint8Array<ArrayBuffer>; w: number; h: number }[]): Blob {
  const parts: BlobPart[] = [];
  const offsets: number[] = [];
  let at = 0;
  const put = (p: string | Uint8Array<ArrayBuffer>) => { parts.push(p); at += p.length; }; // the text is all ASCII
  const obj = (head: string, stream?: string | Uint8Array<ArrayBuffer>) => {
    offsets.push(at);
    put(`${offsets.length} 0 obj\n${head}\n`);
    if (stream !== undefined) { put('stream\n'); put(stream); put('\nendstream\n'); }
    put('endobj\n');
  };
  put('%PDF-1.4\n');
  obj('<< /Type /Catalog /Pages 2 0 R >>');
  obj(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`);
  pages.forEach((p, i) => {
    const id = 3 + i * 3, draw = `q ${PAPER.w} 0 0 ${PAPER.h} 0 0 cm /Im Do Q`;
    obj(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAPER.w} ${PAPER.h}] /Contents ${id + 1} 0 R /Resources << /XObject << /Im ${id + 2} 0 R >> >> >>`);
    obj(`<< /Length ${draw.length} >>`, draw);
    obj(`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>`, p.jpeg);
  });
  const xref = at;
  put(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}

const DOTS = 4; // pixels per point: 288 to the inch, about 7.8 million a page (an iPhone canvas holds 16.7)

/** The signs (from signSvg) as a Letter PDF, one per page. */
export async function signsPdf(svgs: string[], stopped: () => boolean): Promise<Blob | undefined> {
  const canvas = document.createElement('canvas');
  canvas.width = PAPER.w * DOTS;
  canvas.height = PAPER.h * DOTS;
  const c = canvas.getContext('2d')!;
  const pages: Parameters<typeof pdfOf>[0] = [];
  for (const svg of svgs) {
    const img = new Image();
    // Drawn at its full printed size, so it's sharp.
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.replace(`width="${SHEET.w}" height="${SHEET.h}"`, `width="${SHEET.w * DOTS}" height="${SHEET.h * DOTS}"`))}`;
    await img.decode();
    if (stopped()) return undefined;
    c.fillStyle = '#fff';
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.drawImage(img, PAPER.left * DOTS, PAPER.top * DOTS, SHEET.w * DOTS, SHEET.h * DOTS);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', 0.9));
    if (!blob) throw new Error('no picture');
    pages.push({ jpeg: new Uint8Array(await blob.arrayBuffer()), w: canvas.width, h: canvas.height });
  }
  canvas.width = canvas.height = 0; // give an iPhone its memory back now
  return pdfOf(pages);
}
