import { NextRequest, NextResponse } from 'next/server';
import type { FxRateType } from '@/types/trade';
import { fetchLiveFxRates } from '@/lib/fx-rates';

export async function GET(request: NextRequest) {
  const typeParam = request.nextUrl.searchParams.get('type');
  const rateType: FxRateType = typeParam === 'buying' ? 'buying' : 'selling';
  const refreshParam = request.nextUrl.searchParams.get('refresh');
  const forceRefresh = refreshParam === '1' || refreshParam === 'true';

  try {
    const data = await fetchLiveFxRates({ rateType, forceRefresh });
    return NextResponse.json(data, {
      status: 200,
      headers: {
        'Cache-Control':
          forceRefresh || data.stale || data.source === 'frankfurter'
            ? 'no-store'
            : 'public, s-maxage=3600, stale-while-revalidate=21600',
      },
    });
  } catch {
    return NextResponse.json(
      {
        error:
          'TCMB ve yedek kur sağlayıcısına şu anda ulaşılamıyor. Mevcut kurlarla devam edebilir veya manuel düzenleyebilirsiniz.',
      },
      {
        status: 503,
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  }
}
