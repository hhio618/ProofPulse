export async function computeDossierSha256(payload: {
  marketAddress: string;
  side: 'YES' | 'NO';
  note: string;
  links: string[];
}): Promise<string> {
  const canonical = JSON.stringify({
    marketAddress: payload.marketAddress,
    side: payload.side,
    note: payload.note,
    links: payload.links,
  });
  const encoded = new TextEncoder().encode(canonical);
  const hashBuffer = await crypto.subtle.digest('SHA-256', encoded);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
