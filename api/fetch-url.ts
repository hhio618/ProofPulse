interface ApiRequest {
  method?: string;
  body?: unknown;
}

interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (body: unknown) => void;
}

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

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  let parsedBody: Record<string, unknown> = {};
  if (typeof req.body === 'string') {
    try {
      parsedBody = JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      res.status(400).json({ error: 'Invalid JSON body.' });
      return;
    }
  } else if (req.body && typeof req.body === 'object') {
    parsedBody = req.body as Record<string, unknown>;
  }

  const rawUrl = String(parsedBody.url ?? '').trim();
  if (!rawUrl) {
    res.status(400).json({ error: 'URL is required.' });
    return;
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    res.status(400).json({ error: 'Invalid URL format.' });
    return;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    res.status(400).json({ error: 'Only HTTP/HTTPS URLs are supported.' });
    return;
  }

  if (isPrivateOrLocalHostname(parsed.hostname)) {
    res.status(403).json({ error: 'Local or private network URLs are blocked.' });
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);

  try {
    const upstream = await fetch(parsed.toString(), {
      signal: controller.signal,
      headers: {
        'User-Agent': 'ProofPulse-SourceFetcher/1.0',
        Accept: 'text/html,text/plain,application/pdf,application/json,text/csv',
      },
    });
    if (!upstream.ok) {
      res.status(502).json({ error: `Source returned HTTP ${upstream.status}` });
      return;
    }

    const contentType = upstream.headers.get('content-type') ?? 'text/plain';
    const arrayBuffer = await upstream.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);

    const hasPdfMagic =
      bytes.length >= 4 &&
      bytes[0] === 0x25 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x44 &&
      bytes[3] === 0x46; // %PDF
    const isPdf =
      contentType.toLowerCase().includes('application/pdf') ||
      parsed.pathname.toLowerCase().endsWith('.pdf') ||
      hasPdfMagic;

    if (isPdf) {
      const rawFilename = parsed.pathname.split('/').pop() || 'source.pdf';
      const filename = rawFilename.toLowerCase().endsWith('.pdf') ? rawFilename : `${rawFilename}.pdf`;

      if (bytes.byteLength > 20 * 1024 * 1024) {
        res.status(413).json({
          error: 'PDF exceeds 20 MB limit. Open the PDF locally and paste relevant text.',
        });
        return;
      }

      // If larger than 3 MB, instruct client to stream raw binary via /api/fetch-pdf
      // to stay well under Vercel's 4.5 MB buffered JSON serverless limit.
      if (bytes.byteLength > 3 * 1024 * 1024) {
        res.status(200).json({
          url: parsed.toString(),
          contentType: 'application/pdf',
          isPdf: true,
          requiresStream: true,
          filename,
          byteLength: bytes.byteLength,
          extractedAt: new Date().toISOString(),
          text: '',
        });
        return;
      }

      const base64 = Buffer.from(bytes).toString('base64');

      res.status(200).json({
        url: parsed.toString(),
        contentType: 'application/pdf',
        isPdf: true,
        filename,
        byteLength: bytes.byteLength,
        pdfDataUri: `data:application/pdf;base64,${base64}`,
        extractedAt: new Date().toISOString(),
        text: '',
      });
      return;
    }

    if (bytes.byteLength > 10 * 1024 * 1024) {
      res.status(413).json({ error: 'Source document exceeds 10 MB limit.' });
      return;
    }

    const rawBody = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    const textContent = rawBody
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 12000);

    res.status(200).json({
      url: parsed.toString(),
      contentType,
      isPdf: false,
      extractedAt: new Date().toISOString(),
      text: textContent,
    });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Failed to fetch URL content.',
    });
  } finally {
    clearTimeout(timer);
  }
}
