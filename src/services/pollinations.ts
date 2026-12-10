import type {
  HuntPlanResult,
  MarketItem,
  PollinationsModel,
  VerificationResult,
} from '../types';

export const POLLINATIONS_API_BASE = 'https://gen.pollinations.ai';

export async function fetchPollinationsCatalog(): Promise<{
  textModels: PollinationsModel[];
  audioModels: PollinationsModel[];
  defaultTextModel: string;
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
  const textModels = freeModels.filter(
    (m) => !m.id.includes('tts') && !m.id.includes('image') && !m.id.includes('whisper') && m.type !== 'image' && m.type !== 'audio'
  );
  const audioModels = freeModels.filter(
    (m) => m.id.includes('tts') || m.type === 'audio'
  );

  const preferredText = ['openai/gpt-5.4-nano', 'z-ai/glm-5.3-flash', 'openai-fast', 'openai'];
  const defaultText =
    preferredText.find((id) => textModels.some((m) => m.id === id)) ??
    textModels[0]?.id ??
    'openai/gpt-5.4-nano';

  const defaultAudio =
    audioModels.find((m) => m.id === 'openai/tts-1')?.id ??
    audioModels[0]?.id ??
    'openai/tts-1';

  return {
    textModels: textModels.length > 0 ? textModels : [{ id: defaultText, paid_only: false }],
    audioModels: audioModels.length > 0 ? audioModels : [{ id: defaultAudio, paid_only: false }],
    defaultTextModel: defaultText,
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
  return JSON.parse(content) as HuntPlanResult;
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
  return JSON.parse(content) as VerificationResult;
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
