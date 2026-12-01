import { HOME_REGION } from '@/lib/locale';
import { requireSyncAuth } from '@/lib/auth/sync-auth';
import { NextRequest, NextResponse } from 'next/server';
import { deduplicateSearchResults } from '@/lib/foods/dedup';
import { searchLiveProviders } from '@/lib/foods/live-providers';
import { searchServerCatalog } from '@/lib/foods/server-catalog';

export const runtime = 'nodejs';

export async function GET(request: NextRequest): Promise<NextResponse> {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get('q') ?? searchParams.get('query') ?? '').trim();

  const limitParam = (searchParams.get('limit') ?? '').trim();
  const rawLimit = limitParam ? Number(limitParam) : 30;
  const limit = Number.isFinite(rawLimit) && rawLimit > 0
    ? Math.max(1, Math.min(60, Math.round(rawLimit)))
    : 30;

  const region = (searchParams.get('region') ?? '').trim() || HOME_REGION;
  const onlineParam = (searchParams.get('online') ?? '0').trim().toLowerCase();
  // Online databases use the server's API keys, so they are for signed-in devices;
  // others get the offline catalog only.
  const includeOnline =
    (onlineParam === '1' || onlineParam === 'true') && !(await requireSyncAuth(request));

  if (!q) {
    return NextResponse.json(
      {
        items: [],
        source: includeOnline ? 'catalog+live' : 'catalog',
        providersUsed: ['catalog'],
      },
      { status: 200 }
    );
  }

  const catalogItems = await searchServerCatalog(q, { limit, region });

  if (!includeOnline) {
    const items = deduplicateSearchResults(catalogItems).slice(0, limit);
    return NextResponse.json(
      {
        items,
        source: 'catalog' as const,
        providersUsed: ['catalog'],
      },
      {
        status: 200,
        headers: {
          'Cache-Control': 'private, max-age=60',
        },
      }
    );
  }

  const liveResult = await searchLiveProviders(q, {
    region,
    signal: request.signal,
  });

  // The app already shows the offline catalog, so make room for online products:
  // a few top catalog matches, then the live results, then the rest of the catalog.
  const merged = deduplicateSearchResults([
    ...catalogItems.slice(0, 8),
    ...liveResult.items,
    ...catalogItems.slice(8),
  ]).slice(0, limit);
  const providersUsed = ['catalog', ...liveResult.providersUsed];

  return NextResponse.json(
    {
      items: merged,
      source: 'catalog+live' as const,
      ...(liveResult.partialError ? { partialError: liveResult.partialError } : {}),
      providersUsed,
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'private, max-age=60',
      },
    }
  );
}
