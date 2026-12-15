import { open, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { NextRequest, NextResponse } from 'next/server';

const ALLOWED_ASSETS: Readonly<Record<string, string>> = {
  'basemap.pmtiles': 'application/vnd.pmtiles',
  'trees.pmtiles': 'application/vnd.pmtiles',
  'country-mask.geojson': 'application/geo+json; charset=utf-8',
  'sprite.json': 'application/json; charset=utf-8',
  'sprite.png': 'image/png',
  'sprite@2x.json': 'application/json; charset=utf-8',
  'sprite@2x.png': 'image/png',
  'fonts/Noto Sans Regular/0-255.pbf': 'application/x-protobuf',
  'fonts/Noto Sans Regular/8192-8447.pbf': 'application/x-protobuf',
  'FONT-LICENSE.txt': 'text/plain; charset=utf-8',
  'maplibre-gl-worker.mjs': 'application/javascript; charset=utf-8',
};

const CACHE_CONTROL = 'public, max-age=86400';

interface ByteRange {
  start: number;
  end: number;
}

function parseSingleByteRange(header: string, size: number): ByteRange | 'invalid' {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return 'invalid';
  const [, rawStart, rawEnd] = match;
  if (rawStart === '' && rawEnd === '') return 'invalid';

  if (rawStart === '') {
    const suffixLength = Number(rawEnd);
    if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) return 'invalid';
    const start = Math.max(0, size - suffixLength);
    return { start, end: size - 1 };
  }

  const start = Number(rawStart);
  const end = rawEnd === '' ? size - 1 : Math.min(size - 1, Number(rawEnd));
  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    start < 0 ||
    start >= size ||
    end < start
  ) {
    return 'invalid';
  }
  return { start, end };
}

function resolveAsset(segments: string[]): { relPath: string; contentType: string } | null {
  const relPath = segments.join('/');
  const contentType = ALLOWED_ASSETS[relPath];
  if (!contentType) return null;
  return { relPath, contentType };
}

function assetDiskPath(relPath: string): string {
  return join(process.cwd(), 'public', 'map-assets-files', relPath);
}

async function handleRequest(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
  headOnly: boolean,
): Promise<NextResponse> {
  const { path: segments } = await context.params;
  const asset = resolveAsset(segments);
  if (!asset) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  let fileSize: number;
  let mtimeMs: number;
  const fullPath = assetDiskPath(asset.relPath);
  try {
    const info = await stat(fullPath);
    if (!info.isFile()) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    fileSize = info.size;
    mtimeMs = Math.trunc(info.mtimeMs);
  } catch {
    return NextResponse.json({ error: 'Map asset unavailable' }, { status: 503 });
  }

  const etag = `W/"${fileSize}-${mtimeMs}"`;
  const baseHeaders: Record<string, string> = {
    'Content-Type': asset.contentType,
    'Accept-Ranges': 'bytes',
    'Cache-Control': CACHE_CONTROL,
    ETag: etag,
  };

  const rangeHeader = request.headers.get('range');
  if (!rangeHeader) {
    const ifNoneMatch = request.headers.get('if-none-match');
    if (ifNoneMatch && ifNoneMatch.split(',').some((tag) => tag.trim() === etag || tag.trim() === '*')) {
      return new NextResponse(null, { status: 304, headers: baseHeaders });
    }
    if (headOnly) {
      return new NextResponse(null, {
        status: 200,
        headers: { ...baseHeaders, 'Content-Length': String(fileSize) },
      });
    }
    const handle = await open(fullPath, 'r');
    try {
      const buffer = Buffer.allocUnsafe(fileSize);
      const { bytesRead } = await handle.read(buffer, 0, fileSize, 0);
      return new NextResponse(buffer.subarray(0, bytesRead), {
        status: 200,
        headers: { ...baseHeaders, 'Content-Length': String(bytesRead) },
      });
    } finally {
      await handle.close();
    }
  }

  const parsed = parseSingleByteRange(rangeHeader, fileSize);
  if (parsed === 'invalid') {
    return new NextResponse(null, {
      status: 416,
      headers: {
        'Content-Range': `bytes */${fileSize}`,
        'Accept-Ranges': 'bytes',
      },
    });
  }

  const chunkLength = parsed.end - parsed.start + 1;
  const rangeHeaders: Record<string, string> = {
    ...baseHeaders,
    'Content-Range': `bytes ${parsed.start}-${parsed.end}/${fileSize}`,
    'Content-Length': String(chunkLength),
  };

  if (headOnly) {
    return new NextResponse(null, { status: 206, headers: rangeHeaders });
  }

  const handle = await open(fullPath, 'r');
  try {
    const buffer = Buffer.allocUnsafe(chunkLength);
    const { bytesRead } = await handle.read(buffer, 0, chunkLength, parsed.start);
    return new NextResponse(buffer.subarray(0, bytesRead), {
      status: 206,
      headers: {
        ...rangeHeaders,
        'Content-Length': String(bytesRead),
      },
    });
  } finally {
    await handle.close();
  }
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  return handleRequest(request, context, false);
}

export async function HEAD(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  return handleRequest(request, context, true);
}
