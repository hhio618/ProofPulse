export const config = {
  runtime: 'edge',
};

const MAX_PDF_BYTES = 20 * 1024 * 1024; // 20 MB (matches Pollinations inline PDF ceiling)

function isPrivateOrLocalHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower === '0.0.0.0' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  const ipv4Match = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(lower);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  }
  return false;
}

function jsonError(message: string, status: number): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export default async function handler(request: Request): Promise<Response> {
  if (request.method !== 'POST' && request.method !== 'GET') {
    return jsonError('Method not allowed', 405);
  }

  let rawUrl = '';
  if (request.method === 'GET') {
    const reqUrl = new URL(request.url);
    rawUrl = String(reqUrl.searchParams.get('url') ?? '').trim();
  } else {
    try {
      const body = (await request.json()) as { url?: unknown };
      rawUrl = String(body?.url ?? '').trim();
    } catch {
      return jsonError('Invalid JSON body.', 400);
    }
  }

  if (!rawUrl) {
    return jsonError('URL is required.', 400);
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return jsonError('Invalid URL format.', 400);
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return jsonError('Only HTTP/HTTPS URLs are supported.', 400);
  }

  if (isPrivateOrLocalHostname(parsed.hostname)) {
    return jsonError('Local or private network URLs are blocked.', 403);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);

  try {
    const upstream = await fetch(parsed.toString(), {
      signal: controller.signal,
      headers: {
        'User-Agent': 'ProofPulse-SourceFetcher/1.0',
        Accept: 'application/pdf,*/*',
      },
    });

    if (!upstream.ok) {
      clearTimeout(timer);
      return jsonError(`Source returned HTTP ${upstream.status}`, 502);
    }

    const declaredLength = Number(upstream.headers.get('content-length') ?? 0);
    if (Number.isFinite(declaredLength) && declaredLength > MAX_PDF_BYTES) {
      clearTimeout(timer);
      return jsonError('PDF exceeds 20 MB limit supported by Pollinations.', 413);
    }

    if (!upstream.body) {
      clearTimeout(timer);
      return jsonError('Upstream returned an empty body.', 502);
    }

    // Stream raw binary bytes while enforcing the 20 MB safety cap
    let totalBytes = 0;
    const limiter = new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, ctrl) {
        totalBytes += chunk.byteLength;
        if (totalBytes > MAX_PDF_BYTES) {
          ctrl.error(new Error('PDF exceeds 20 MB limit.'));
          return;
        }
        ctrl.enqueue(chunk);
      },
      flush() {
        clearTimeout(timer);
      },
    });

    const contentType = upstream.headers.get('content-type') || 'application/pdf';
    const rawFilename = parsed.pathname.split('/').pop() || 'document.pdf';
    const safeFilename = (rawFilename.toLowerCase().endsWith('.pdf') ? rawFilename : `${rawFilename}.pdf`)
      .replace(/[^a-zA-Z0-9._-]/g, '_');

    return new Response(upstream.body.pipeThrough(limiter), {
      status: 200,
      headers: {
        'Content-Type': contentType.toLowerCase().includes('pdf') ? 'application/pdf' : contentType,
        'X-Source-Filename': safeFilename,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    clearTimeout(timer);
    return jsonError(err instanceof Error ? err.message : 'Failed to stream PDF.', 502);
  }
}
