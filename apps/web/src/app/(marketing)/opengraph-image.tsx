import { ImageResponse } from 'next/og';

export const alt = 'Renza: restaurant websites, QR table ordering and kitchen display';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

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
        background: 'linear-gradient(135deg, #ffffff 0%, #ecfeff 55%, #a5f3fc 100%)',
        color: '#0f172a',
        fontFamily: 'sans-serif',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
        <div
          style={{
            width: 72,
            height: 72,
            borderRadius: 20,
            background: '#0e7490',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 999,
              border: '6px solid #ffffff',
              display: 'flex',
            }}
          />
        </div>
        <div style={{ fontSize: 56, fontWeight: 800, letterSpacing: -2 }}>Renza</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
        <div
          style={{
            fontSize: 68,
            fontWeight: 800,
            lineHeight: 1.05,
            letterSpacing: -2,
            maxWidth: 950,
          }}
        >
          Guests scan, order, and your kitchen sees it instantly.
        </div>
        <div style={{ fontSize: 30, color: '#155e75' }}>
          Restaurant websites, QR table ordering and live kitchen screens
        </div>
      </div>
    </div>,
    size,
  );
}
