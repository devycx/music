import { NextResponse } from 'next/server';

export function json(data: unknown, maxAge = 60): NextResponse {
  return NextResponse.json(data, {
    headers: { 'Cache-Control': `public, max-age=${maxAge}, stale-while-revalidate=${maxAge * 2}` },
  });
}

export function fail(err: unknown): NextResponse {
  const message = err instanceof Error ? err.message : String(err);
  const status = /status (\d+)/.exec(message)?.[1];
  const code = status === undefined ? 502 : Number(status);
  return NextResponse.json({ error: message }, { status: code >= 400 && code < 600 ? code : 502 });
}

export function bad(message: string): NextResponse {
  return NextResponse.json({ error: message }, { status: 400 });
}
