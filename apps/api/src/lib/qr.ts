import { readFile } from 'node:fs/promises';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import sharp from 'sharp';
import { isRestaurantUploadUrl, restaurantUploadDir } from './uploads';

// Black on white, medium error correction, quiet zone: scans reliably on cheap phones and in dim light.
const QR_OPTIONS = { errorCorrectionLevel: 'M', margin: 2 } as const;

export const qrPng = (text: string, width = 600) =>
  QRCode.toBuffer(text, { ...QR_OPTIONS, type: 'png', width });
export const qrSvg = (text: string) => QRCode.toString(text, { ...QR_OPTIONS, type: 'svg' });

/** Logo for the print sheet: only our own uploads (no fetching remote URLs), converted to PNG for pdfkit. */
async function loadLogo(restaurantId: string, logoUrl: string | null): Promise<Buffer | null> {
  if (!logoUrl || !isRestaurantUploadUrl(restaurantId, logoUrl)) return null;
  try {
    const file = path.join(restaurantUploadDir(restaurantId), path.basename(logoUrl));
    return await sharp(await readFile(file))
      .resize({ height: 96, width: 96, fit: 'inside' })
      .png()
      .toBuffer();
  } catch {
    return null; // missing or broken logo: print the sheet without it
  }
}

export type QrSheetCard = { label: string; url: string };

/** A4 PDF, 6 cards per page (2 × 3), dashed cut lines: logo, restaurant name, table label, QR, "Scan to order". */
export async function qrSheetPdf(opts: {
  restaurantId: string;
  restaurantName: string;
  logoUrl: string | null;
  cards: QrSheetCard[];
}): Promise<Buffer> {
  const logo = await loadLogo(opts.restaurantId, opts.logoUrl);
  const qrs = await Promise.all(opts.cards.map((c) => qrPng(c.url, 400)));

  const doc = new PDFDocument({
    size: 'A4',
    margin: 0,
    info: { Title: `${opts.restaurantName} — table QR codes`, Creator: 'Scanzaa' },
  });
  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const margin = 36;
  const gap = 18;
  const cols = 2;
  const rows = 3;
  const cardW = (doc.page.width - margin * 2 - gap * (cols - 1)) / cols;
  const cardH = (doc.page.height - margin * 2 - gap * (rows - 1)) / rows;
  const qrSize = 132;

  opts.cards.forEach((card, i) => {
    const slot = i % (cols * rows);
    if (i > 0 && slot === 0) doc.addPage({ size: 'A4', margin: 0 });
    const x = margin + (slot % cols) * (cardW + gap);
    const y = margin + Math.floor(slot / cols) * (cardH + gap);

    doc
      .save()
      .roundedRect(x, y, cardW, cardH, 10)
      .dash(4, { space: 4 })
      .lineWidth(0.8)
      .stroke('#9ca3af')
      .restore();

    // Header: logo (if any) + restaurant name
    const nameX = logo ? x + 52 : x + 12;
    if (logo) doc.image(logo, x + 12, y + 12, { fit: [32, 32] });
    doc
      .fillColor('#111827')
      .font('Helvetica-Bold')
      .fontSize(13)
      .text(opts.restaurantName, nameX, y + 21, {
        width: x + cardW - 12 - nameX,
        align: logo ? 'left' : 'center',
        lineBreak: false,
        ellipsis: true,
      });

    // Table label
    doc
      .font('Helvetica-Bold')
      .fontSize(22)
      .text(card.label, x + 12, y + 52, {
        width: cardW - 24,
        align: 'center',
        lineBreak: false,
        ellipsis: true,
      });

    // QR
    doc.image(qrs[i]!, x + (cardW - qrSize) / 2, y + 84, { width: qrSize, height: qrSize });

    // Call to action
    doc
      .font('Helvetica')
      .fontSize(11)
      .fillColor('#374151')
      .text('Scan to order', x + 12, y + 84 + qrSize + 8, { width: cardW - 24, align: 'center' });
  });

  if (opts.cards.length === 0) {
    doc.font('Helvetica').fontSize(14).text('No tables to print.', margin, margin);
  }
  doc.end();
  return done;
}
