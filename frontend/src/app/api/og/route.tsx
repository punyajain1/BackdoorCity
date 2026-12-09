import { ImageResponse } from 'next/og';
import { NextRequest } from 'next/server';

export const runtime = 'edge';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);

    const type = searchParams.get('type');
    const title = searchParams.get('title');
    const area = searchParams.get('area');
    const category = searchParams.get('category');
    const city = searchParams.get('city');
    const to = searchParams.get('to');
    const from = searchParams.get('from');
    const stops = searchParams.get('stops');

    const isGift = type === 'gift';
    const isSpot = !isGift && title && area && category;

    return new ImageResponse(
      (
        <div
          style={{
            height: '100%',
            width: '100%',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            backgroundColor: '#0a0a0a',
            padding: '80px',
            fontFamily: 'system-ui, sans-serif',
            borderTop: isGift ? '8px solid #dc2626' : undefined,
            borderBottom: isGift ? '8px solid #16a34a' : undefined,
          }}
        >
          {/* Top Logo / Brand */}
          <div
            style={{
              display: 'flex',
              width: '100%',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                fontSize: 32,
                fontWeight: 800,
                letterSpacing: '0.25em',
                color: '#ffffff',
                textTransform: 'uppercase',
              }}
            >
              backdoorcity
            </div>
            {isGift && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  fontSize: 26,
                  fontWeight: 700,
                  color: '#ffffff',
                  border: '2px solid #333333',
                  borderRadius: '9999px',
                  padding: '10px 24px',
                  backgroundColor: '#111111',
                }}
              >
                <span>🎁</span>
                <span>CHRISTMAS MYSTERY CARD</span>
              </div>
            )}
          </div>

          {/* Main Content */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
            }}
          >
            {isGift ? (
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    fontSize: 36,
                    color: '#22c55e',
                    marginBottom: 18,
                    fontWeight: 600,
                  }}
                >
                  {`For ${to || 'You'} · From ${from || 'Secret Santa'}`}
                </div>
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    fontSize: 76,
                    fontWeight: 800,
                    letterSpacing: '-0.02em',
                    color: '#ffffff',
                    lineHeight: 1.12,
                    marginBottom: 22,
                  }}
                >
                  {title || `Mystery Day in ${city || 'the City'}`}
                </div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    fontSize: 40,
                    fontWeight: 500,
                    color: '#aaaaaa',
                  }}
                >
                  {`${stops || '3'} secret stops in ${city || 'India'} · Tap to unwrap`}
                </div>
              </div>
            ) : isSpot ? (
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    fontSize: 36,
                    color: '#888888',
                    marginBottom: 20,
                  }}
                >
                  {city ? `${city} · ` : ''}{category}
                </div>
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    fontSize: 84,
                    fontWeight: 800,
                    letterSpacing: '-0.02em',
                    color: '#ffffff',
                    lineHeight: 1.1,
                    marginBottom: 20,
                  }}
                >
                  {title}
                </div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    fontSize: 48,
                    fontWeight: 500,
                    color: '#aaaaaa',
                  }}
                >
                  <span style={{ marginRight: '16px' }}>📍</span>
                  <span>{area}</span>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    fontSize: 96,
                    fontWeight: 800,
                    letterSpacing: '-0.02em',
                    color: '#ffffff',
                    lineHeight: 1.1,
                    marginBottom: 30,
                  }}
                >
                  <span>India's underground</span>
                  <span>city guide.</span>
                </div>
                <div
                  style={{
                    display: 'flex',
                    fontSize: 48,
                    fontWeight: 500,
                    color: '#888888',
                  }}
                >
                  Discover the best spots in the city.
                </div>
              </div>
            )}
          </div>
          
          {/* Bottom branding / decorative */}
          <div
            style={{
              display: 'flex',
              width: '100%',
              justifyContent: 'space-between',
              alignItems: 'flex-end',
              borderTop: '2px solid #333',
              paddingTop: '40px',
            }}
          >
             <div style={{ display: 'flex', fontSize: 32, color: '#555' }}>
                Curated by locals.
             </div>
             <div style={{ display: 'flex', fontSize: 32, color: '#555', fontFamily: 'monospace' }}>
                {isGift ? 'gift/unwrap' : isSpot ? 'share/spot' : 'explore/city'}
             </div>
          </div>
        </div>
      ),
      {
        width: 1200,
        height: 630,
      }
    );
  } catch (e: any) {
    console.error(e);
    return new Response('Failed to generate OG image', { status: 500 });
  }
}
