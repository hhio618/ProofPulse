import { extractPdfViaPollinations } from './pollinations';

const MAX_PDF_BYTES = 20 * 1024 * 1024;

function blobToDataUri(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to encode PDF as base64.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read streamed PDF bytes.'));
    reader.readAsDataURL(blob);
  });
}

async function streamPdfDataUri(url: string): Promise<{ pdfDataUri: string; filename: string }> {
  // Try streaming proxy (/api/fetch-pdf -> Vercel Edge stream or Node stream) up to 20 MB
  let blob: Blob | null = null;
  let filename = url.split('/').pop()?.split('?')[0] || 'document.pdf';
  if (!filename.toLowerCase().endsWith('.pdf')) {
    filename = `${filename}.pdf`;
  }

  const proxyRes = await fetch('/api/fetch-pdf', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });

  if (proxyRes.ok) {
    const headerFilename = proxyRes.headers.get('X-Source-Filename');
    if (headerFilename) filename = headerFilename;
    blob = await proxyRes.blob();
  } else {
    const errBody = await proxyRes.json().catch(() => ({}));
    // If proxy failed, try direct browser fetch for CORS-enabled hosts as fallback
    try {
      const directRes = await fetch(url);
      if (directRes.ok) {
        blob = await directRes.blob();
      }
    } catch {
      // ignore direct CORS error and surface proxy error below
    }
    if (!blob) {
      throw new Error(errBody?.error || `Failed to stream PDF (${proxyRes.status})`);
    }
  }

  if (blob.size > MAX_PDF_BYTES) {
    throw new Error('PDF exceeds 20 MB limit supported by Pollinations.');
  }

  const pdfDataUri = await blobToDataUri(
    blob.type === 'application/pdf' ? blob : new Blob([blob], { type: 'application/pdf' })
  );
  return { pdfDataUri, filename };
}

export async function fetchSourceAndExtractText(params: {
  url: string;
  question: string;
  cutoffTime: string;
  polliApiKey: string | null;
  selectedPolliModel: string;
  onNotice?: (message: string) => void;
}): Promise<{ text: string; isPdf: boolean }> {
  const cleanUrl = params.url.trim();
  let looksLikePdf = false;
  try {
    looksLikePdf = new URL(cleanUrl).pathname.toLowerCase().endsWith('.pdf');
  } catch {
    looksLikePdf = cleanUrl.toLowerCase().includes('.pdf');
  }

  let pdfDataUri: string | null = null;
  let filename = 'document.pdf';

  if (looksLikePdf) {
    if (!params.polliApiKey) {
      throw new Error(
        'Connect Pollinations Pay in the top bar so the LLM can read and extract PDF URLs directly.'
      );
    }
    params.onNotice?.('Streaming PDF up to 20 MB...');
    const streamed = await streamPdfDataUri(cleanUrl);
    pdfDataUri = streamed.pdfDataUri;
    filename = streamed.filename;
  } else {
    const res = await fetch('/api/fetch-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: cleanUrl }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to fetch URL text');
    }

    if (!data.isPdf) {
      return { text: String(data.text ?? ''), isPdf: false };
    }

    filename = String(data.filename || 'document.pdf');
    if (!params.polliApiKey) {
      throw new Error(
        `PDF fetched (${filename}). Connect Pollinations Pay in the top bar so the LLM can read and extract this PDF directly.`
      );
    }

    if (data.pdfDataUri) {
      pdfDataUri = String(data.pdfDataUri);
    } else if (data.requiresStream) {
      params.onNotice?.(`Streaming ${filename} (up to 20 MB)...`);
      const streamed = await streamPdfDataUri(cleanUrl);
      pdfDataUri = streamed.pdfDataUri;
      filename = streamed.filename;
    }
  }

  if (!pdfDataUri || !params.polliApiKey) {
    throw new Error('Could not load PDF data for LLM extraction.');
  }

  params.onNotice?.(`Reading ${filename} directly with Pollinations LLM...`);
  const { extractedText, modelUsed } = await extractPdfViaPollinations(
    params.polliApiKey,
    params.selectedPolliModel,
    {
      question: params.question,
      cutoffTime: params.cutoffTime,
      url: cleanUrl,
      filename,
      pdfDataUri,
    }
  );
  params.onNotice?.(`PDF extracted directly by ${modelUsed}.`);
  return { text: extractedText, isPdf: true };
}
