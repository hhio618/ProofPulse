import type {
  HuntPlanResult,
  LiveHuntResult,
  MarketItem,
  PollinationsModel,
  VerificationResult,
} from '../types';

export const POLLINATIONS_API_BASE = 'https://gen.pollinations.ai';

function parseModelJson<T>(rawContent: string): T {
  const trimmed = rawContent.trim();
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(unfenced) as T;
  } catch {
    const start = unfenced.indexOf('{');
    const end = unfenced.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(unfenced.slice(start, end + 1)) as T;
    }
    throw new Error('Model returned non-JSON response. Try another Pollinations model.');
  }
}

export async function fetchPollinationsCatalog(): Promise<{
  textModels: PollinationsModel[];
  audioModels: PollinationsModel[];
  defaultTextModel: string;
  defaultSearchModel: string;
  defaultAudioModel: string;
}> {
  const res = await fetch(`${POLLINATIONS_API_BASE}/v1/models`);
  if (!res.ok) {
    throw new Error(`Pollinations model catalog returned HTTP ${res.status}`);
  }
  const raw = (await res.json()) as any;
  const list: PollinationsModel[] = Array.isArray(raw)
    ? raw
    : Array.isArray(raw?.data)
      ? raw.data
      : [];

  const freeModels = list.filter((m) => m && m.paid_only === false && m.id);
  const allTextCandidates = freeModels.filter(
    (m) =>
      !m.id.includes('tts') &&
      !m.id.includes('image') &&
      !m.id.includes('whisper') &&
      m.type !== 'image' &&
      m.type !== 'audio'
  );

  // Put official (non-community) and web_search models first for clean selection
  const officialText = allTextCandidates.filter((m) => !m.community);
  const searchCommunity = allTextCandidates.filter(
    (m) => m.community && Array.isArray(m.capabilities) && m.capabilities.includes('web_search')
  );
  const textModels = [...officialText, ...searchCommunity];

  const audioModels = freeModels.filter(
    (m) => m.id.includes('tts') || m.type === 'audio'
  );

  const preferredText = ['openai/gpt-5.4-nano', 'z-ai/glm-5.3-flash', 'openai-fast', 'openai'];
  const defaultText =
    preferredText.find((id) => textModels.some((m) => m.id === id)) ??
    textModels[0]?.id ??
    'openai/gpt-5.4-nano';

  const preferredSearch = [
    'community/pollinations-ai/polli',
    'community/pollinations-ai/floret',
  ];
  const defaultSearch =
    preferredSearch.find((id) => textModels.some((m) => m.id === id)) ??
    textModels.find((m) => Array.isArray(m.capabilities) && m.capabilities.includes('web_search'))?.id ??
    defaultText;

  const defaultAudio =
    audioModels.find((m) => m.id === 'openai/tts-1')?.id ??
    audioModels[0]?.id ??
    'openai/tts-1';

  return {
    textModels: textModels.length > 0 ? textModels : [{ id: defaultText, paid_only: false }],
    audioModels: audioModels.length > 0 ? audioModels : [{ id: defaultAudio, paid_only: false }],
    defaultTextModel: defaultText,
    defaultSearchModel: defaultSearch,
    defaultAudioModel: defaultAudio,
  };
}

export async function fetchPollinationsBalance(apiKey: string): Promise<number | null> {
  const res = await fetch(`${POLLINATIONS_API_BASE}/account/balance`, {
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
  });
  if (!res.ok) return null;
  const data = (await res.json()) as any;
  const val = Number(data?.balance ?? data?.pollen ?? data?.credits);
  return Number.isFinite(val) ? val : null;
}

export async function generatePlanViaPollinations(
  apiKey: string,
  model: string,
  market: MarketItem
): Promise<HuntPlanResult> {
  const prompt = [
    `Analyze this prediction market for primary-source evidence mining:`,
    `Platform: ${market.platform}`,
    `Question: ${market.question}`,
    `Probability: ${market.probability}%`,
    `Cutoff: ${market.cutoffTime}`,
    `Rules: ${market.description}`,
    ``,
    `Return valid JSON matching:`,
    `{`,
    `  "resolutionCriteria": "string",`,
    `  "cutoffSummary": "string",`,
    `  "keyEntities": ["string"],`,
    `  "primarySearchQueries": [{"query":"string","targetInstitution":"string","sourceType":"string","rationale":"string"}],`,
    `  "disqualifiers": ["string"]`,
    `}`,
    `Focus ONLY on dated official registries, gov statistics, filings, gauges, or court minutes. Reject news aggregators and recalculated math.`,
  ].join('\n');

  const res = await fetch(`${POLLINATIONS_API_BASE}/v1/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: 'You are a prediction-market evidence analyst. Output strict JSON only.',
        },
        { role: 'user', content: prompt },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Pollinations error (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as any;
  const content = data?.choices?.[0]?.message?.content ?? '{}';
  return parseModelJson<HuntPlanResult>(content);
}

export async function liveHuntViaPollinations(
  apiKey: string,
  model: string,
  params: {
    question: string;
    cutoffTime: string;
    queries: string[];
  }
): Promise<LiveHuntResult> {
  const prompt = [
    `Find dated, authoritative primary-source evidence or live catalysts for this prediction market:`,
    `Question: ${params.question}`,
    `Cutoff: ${params.cutoffTime || 'Current'}`,
    params.queries.length > 0 ? `Focus queries: ${params.queries.slice(0, 4).join(' | ')}` : '',
    ``,
    `Prioritize official government releases, statistical agencies, registries, court/regulatory filings, and institutional URLs. Quote exact figures and publication dates clearly.`,
    `Return ONLY valid JSON matching:`,
    `{`,
    `  "summary": "string (concise factual summary with exact dates and figures)",`,
    `  "sources": [{"uri": "https://...", "title": "Source title"}]`,
    `}`,
  ].join('\n');

  const res = await fetch(`${POLLINATIONS_API_BASE}/v1/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content:
            'You are a factual primary-source researcher. Only cite real URLs found or known directly; never invent fake URLs. Output strict JSON only.',
        },
        { role: 'user', content: prompt },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Pollinations error (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as any;
  const content = String(data?.choices?.[0]?.message?.content ?? '{}');

  try {
    const parsed = parseModelJson<Partial<LiveHuntResult>>(content);
    const sources = Array.isArray(parsed.sources)
      ? parsed.sources
          .filter((s) => s && typeof s.uri === 'string' && /^https?:\/\//i.test(s.uri))
          .map((s) => ({ uri: s.uri, title: String(s.title || s.uri) }))
      : [];
    return {
      summary: String(parsed.summary || '').trim() || 'No summary returned.',
      sources,
    };
  } catch {
    // Graceful fallback if search agent returned plain prose with links
    const urls = Array.from(new Set(content.match(/https?:\/\/[^\s)>\]]+/g) ?? []));
    return {
      summary: content.trim(),
      sources: urls.slice(0, 6).map((uri) => ({ uri, title: uri })),
    };
  }
}

export async function verifyEvidenceViaPollinations(
  apiKey: string,
  model: string,
  params: {
    question: string;
    cutoffTime: string;
    sourceUrl: string;
    sourceText: string;
    committedDirection?: string;
    mode?: 'delphi' | 'trading';
    probability?: number;
  }
): Promise<VerificationResult> {
  const prompt = [
    `Verify whether this text is strong primary-source evidence for the market:`,
    `Workflow Mode: ${params.mode === 'trading' ? 'Market Trading & Fair-Odds Edge' : 'Delphi Evidence Mining'}`,
    `Question: ${params.question}`,
    `Current Market YES Odds: ${params.probability ?? 50}%`,
    `Cutoff: ${params.cutoffTime}`,
    `URL: ${params.sourceUrl || 'None'}`,
    params.committedDirection ? `Locked Direction: ${params.committedDirection}` : '',
    `Source Text:\n${params.sourceText.slice(0, 9000)}`,
    ``,
    `Return valid JSON matching:`,
    `{`,
    `  "isPrimarySource": boolean,`,
    `  "isWithinCutoff": boolean,`,
    `  "isCalculationOrSpeculation": boolean,`,
    `  "recommendedDirection": "YES" | "NO" | "NEUTRAL",`,
    `  "verdict": "STRONG_EVIDENCE" | "WEAK_OR_SECONDARY" | "REJECT_RISK",`,
    `  "verdictReason": "string",`,
    `  "sourceDate": "string",`,
    `  "verbatimQuote": "string",`,
    `  "submissionNote": "string (max 450 chars, dated primary attribution)",`,
    `  "briefScript": "string (20-second spoken summary)",`,
    `  "fairProbability": number (0 to 100),`,
    `  "recommendedAction": "BUY_YES" | "BUY_NO" | "PASS",`,
    `  "edgeThesis": "string (1-2 sentences comparing fairProbability to market odds)"`,
    `}`,
  ].join('\n');

  const res = await fetch(`${POLLINATIONS_API_BASE}/v1/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: 'You are a strict prediction-market evidence judge. Output strict JSON only.',
        },
        { role: 'user', content: prompt },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Pollinations error (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as any;
  const content = data?.choices?.[0]?.message?.content ?? '{}';
  return parseModelJson<VerificationResult>(content);
}

export async function extractPdfViaPollinations(
  apiKey: string,
  model: string,
  params: {
    question: string;
    cutoffTime: string;
    url: string;
    filename: string;
    pdfDataUri: string;
  }
): Promise<{ extractedText: string; modelUsed: string }> {
  const prompt = [
    `Read this attached PDF directly and extract verbatim-faithful evidence relevant to the prediction market below.`,
    `Market Question: ${params.question}`,
    `Cutoff Time: ${params.cutoffTime}`,
    `Source URL: ${params.url}`,
    ``,
    `Instructions:`,
    `- Extract ALL exact publication/filing dates, resolution identifiers, key figures/tables, and direct verbatim quotes relevant to the market question.`,
    `- Do NOT invent, extrapolate, or alter numbers or dates.`,
    `- Return valid JSON matching: {"extractedText": "extracted dates, verbatim quotes, and factual excerpts"}`,
  ].join('\n');

  const callModel = async (targetModel: string) =>
    fetch(`${POLLINATIONS_API_BASE}/v1/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: targetModel,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              'You read PDF files directly and extract exact publication dates, figures, and verbatim quotes relevant to prediction markets. Output strict JSON only.',
          },
          {
            role: 'user',
            content: [
              {
                type: 'file',
                file: {
                  filename: params.filename || 'document.pdf',
                  mime_type: 'application/pdf',
                  file_data: params.pdfDataUri,
                },
              },
              {
                type: 'text',
                text: prompt,
              },
            ],
          },
        ],
      }),
    });

  let usedModel = model;
  let res = await callModel(usedModel);

  // If the user's selected model does not support file/PDF parts (HTTP 400), retry once with openai/gpt-5.4-nano
  if (res.status === 400 && usedModel !== 'openai/gpt-5.4-nano') {
    usedModel = 'openai/gpt-5.4-nano';
    res = await callModel(usedModel);
  }

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Pollinations PDF read error (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as any;
  const content = String(data?.choices?.[0]?.message?.content ?? '');
  try {
    const parsed = parseModelJson<{ extractedText?: string }>(content);
    const cleaned = String(parsed.extractedText ?? '').trim();
    if (cleaned) {
      return { extractedText: cleaned, modelUsed: usedModel };
    }
  } catch {
    // Fallback if model returned plain text
  }

  const fallback = content.trim();
  if (!fallback) {
    throw new Error('Model returned empty text for this PDF.');
  }
  return { extractedText: fallback, modelUsed: usedModel };
}

export async function generateAudioBriefViaPollinations(
  apiKey: string,
  audioModel: string,
  text: string
): Promise<string> {
  const res = await fetch(`${POLLINATIONS_API_BASE}/v1/audio/speech`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: audioModel,
      input: text,
      voice: 'nova',
    }),
  });

  if (!res.ok) {
    throw new Error(`Pollinations TTS returned HTTP ${res.status}`);
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}
