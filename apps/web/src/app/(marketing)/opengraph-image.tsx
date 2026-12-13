import { ImageResponse } from 'next/og';
import {
  MARK_PATH,
  MARK_TRANSFORM,
  SCAN_PATH,
  SCAN_TRANSFORM,
  SPARKLE_PATH,
  ZAA_PATH,
  ZAA_TRANSFORM,
} from '@/components/brand/logoPaths';

export const alt = 'Scanzaa: restaurant websites, QR table ordering and kitchen display';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

/** The full logo as one data-URI SVG (Satori draws <img> reliably; inline SVG transforms less so). */
const logo = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="228 302 1510 440">` +
    `<path transform="${MARK_TRANSFORM}" d="${MARK_PATH}" fill="#fff" fill-rule="evenodd"/>` +
    `<path d="${SPARKLE_PATH}" stroke="#479087" stroke-width="9"/>` +
    `<path transform="${SCAN_TRANSFORM}" d="${SCAN_PATH}" fill="#fff" fill-rule="evenodd"/>` +
    `<path transform="${ZAA_TRANSFORM}" d="${ZAA_PATH}" fill="#479087" fill-rule="evenodd"/>` +
    `</svg>`,
)}`;

/** Generated at build time (static route). */
export default function OpengraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: 80,
        backgroundColor: '#060b0d',
        backgroundImage:
          'radial-gradient(circle at 85% 15%, rgba(71,144,135,0.35), transparent 45%)',
        color: '#e9f5f3',
        fontFamily: 'sans-serif',
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- Satori renders plain <img> only */}
      <img src={logo} width={412} height={120} alt="" />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
        <div
          style={{
            fontSize: 68,
            fontWeight: 800,
            lineHeight: 1.05,
            letterSpacing: -2,
            maxWidth: 980,
          }}
        >
          Guests scan, order, and your kitchen sees it instantly.
        </div>
        <div style={{ display: 'flex', gap: 40, fontSize: 30, color: '#479087', letterSpacing: 6 }}>
          <span>SCAN</span>
          <span>DISCOVER</span>
          <span>DINE</span>
        </div>
      </div>
    </div>,
    size,
  );
}
