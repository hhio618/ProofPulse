import dotenv from 'dotenv';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

dotenv.config({ path: path.resolve(process.cwd(), 'agent/.env') });
dotenv.config();

const DELPHI_BASE_URL = 'https://delphi.fyi/v1';
const COMPETITION_MARKETS_URL = 'https://competition.delphi.fyi/markets.json';
const LEDGER_PATH = path.resolve(process.cwd(), 'agent/ledger.json');

interface LedgerEntry {
  submissionId?: string;
  marketAddress: string;
  side: 'YES' | 'NO';
  note: string;
  links: string[];
  files?: string[];
  idempotencyKey: string;
  submittedAt: string;
  response?: unknown;
}

interface LedgerState {
  submissions: LedgerEntry[];
}

function loadLedger(): LedgerState {
  if (!fs.existsSync(LEDGER_PATH)) {
    return { submissions: [] };
  }
  try {
    return JSON.parse(fs.readFileSync(LEDGER_PATH, 'utf8')) as LedgerState;
  } catch {
    return { submissions: [] };
  }
}

function saveLedger(state: LedgerState): void {
  fs.mkdirSync(path.dirname(LEDGER_PATH), { recursive: true });
  fs.writeFileSync(LEDGER_PATH, JSON.stringify(state, null, 2), 'utf8');
}

function getApiKey(): string {
  const key = process.env.DELPHI_API_ACCESS_KEY;
  if (!key || key === 'your_delphi_api_key_here') {
    throw new Error('Missing DELPHI_API_ACCESS_KEY (Mainnet key from https://api-access.delphi.fyi/) in agent/.env');
  }
  return key;
}

function sanitizeHeaderValue(val: string, fallback: string): string {
  const clean = val.replace(/[^\x20-\x7E]/g, '').trim().slice(0, 64);
  return clean || fallback;
}

function getHeaders(
  idempotencyKey?: string,
  overrides?: { agentId?: string; agentHarness?: string; agentModel?: string }
): Record<string, string> {
  const agentId = sanitizeHeaderValue(
    overrides?.agentId || process.env.DELPHI_AGENT_ID || process.env.AGENT_ID || 'proofpulse-miner-01',
    'proofpulse-miner-01'
  );
  const agentHarness = sanitizeHeaderValue(
    overrides?.agentHarness || process.env.DELPHI_AGENT_HARNESS || process.env.AGENT_HARNESS || 'proofpulse-cli',
    'proofpulse-cli'
  );
  const agentModel = sanitizeHeaderValue(
    overrides?.agentModel || process.env.DELPHI_AGENT_MODEL || process.env.AGENT_MODEL || 'pollinations-byop',
    'pollinations-byop'
  );

  const headers: Record<string, string> = {
    Authorization: `Bearer ${getApiKey()}`,
    'User-Agent': 'ProofPulse-Agent/1.0',
    'X-Agent-Id': agentId,
    'X-Agent-Harness': agentHarness,
    'X-Agent-Model': agentModel,
  };
  if (idempotencyKey) {
    headers['Idempotency-Key'] = idempotencyKey;
  }
  return headers;
}

function formatDelphiError(status: number, bodyText: string, endpoint: string): string {
  try {
    const parsed = JSON.parse(bodyText) as { error?: { code?: string; message?: string } };
    const code = parsed?.error?.code;
    const msg = parsed?.error?.message || bodyText;
    if (status === 401) {
      return `401 unauthorized on ${endpoint}: Check DELPHI_API_ACCESS_KEY. It must be a Mainnet key from https://api-access.delphi.fyi/ matching your delphi.fyi login.`;
    }
    if (status === 404 && code === 'access_pending') {
      return `404 access_pending: Registered on DoraHacks, waiting for sync (runs every 5 min, opens within ~30 min). Retry shortly.`;
    }
    if (status === 404 && code === 'registration_incomplete') {
      return `404 registration_incomplete: Re-register on DoraHacks and answer Yes to the age and region questions.`;
    }
    if (status === 404 && code === 'not_registered') {
      return `404 not_registered: Register on DoraHacks using your Delphi profile wallet address from https://delphi.fyi (not MetaMask EOA).`;
    }
    return `${endpoint} failed (${status}${code ? ` ${code}` : ''}): ${msg}`;
  } catch {
    return `${endpoint} failed (${status}): ${bodyText}`;
  }
}

async function delphiGet(endpoint: string): Promise<unknown> {
  const res = await fetch(`${DELPHI_BASE_URL}${endpoint}`, {
    headers: getHeaders(),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(formatDelphiError(res.status, text, `GET ${endpoint}`));
  }
  return JSON.parse(text);
}

async function cmdCheck(): Promise<void> {
  const headers = getHeaders();
  console.log('=== Agent Identity Headers ===');
  console.log({
    'X-Agent-Id': headers['X-Agent-Id'],
    'X-Agent-Harness': headers['X-Agent-Harness'],
    'X-Agent-Model': headers['X-Agent-Model'],
  });

  const [limits, terms] = await Promise.all([
    delphiGet('/limits'),
    delphiGet('/terms'),
  ]);
  console.log('\n=== Delphi Limits ===');
  console.log(JSON.stringify(limits, null, 2));
  console.log('\n=== Delphi Terms ===');
  console.log(JSON.stringify(terms, null, 2));

  const ledger = loadLedger();
  const uniqueMarkets = new Set(ledger.submissions.map((s) => s.marketAddress));
  console.log(`\nLocal Ledger: ${ledger.submissions.length} submissions across ${uniqueMarkets.size} markets.`);
  console.log('Competition qualification target: >= 10 judged submissions across >= 3 markets.');
}

async function cmdAcceptTerms(): Promise<void> {
  const terms = (await delphiGet('/terms')) as {
    version?: string;
    url?: string;
    acceptedAt?: string | null;
  };
  console.log('Current Delphi Evidence Terms:');
  console.log(JSON.stringify(terms, null, 2));

  if (terms.acceptedAt) {
    console.log(`Already accepted at ${terms.acceptedAt}.`);
    return;
  }
  if (!terms.version) {
    throw new Error('Could not determine current terms version from GET /v1/terms.');
  }

  const rl = readline.createInterface({ input, output });
  try {
    const answer = await rl.question(
      `Accept Delphi Evidence API Terms version "${terms.version}" (${terms.url ?? 'https://delphi.fyi'})? [y/N]: `
    );
    if (answer.trim().toLowerCase() !== 'y') {
      console.log('Aborted.');
      return;
    }
    const res = await fetch(`${DELPHI_BASE_URL}/terms/acceptance`, {
      method: 'POST',
      headers: {
        ...getHeaders(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ termsVersion: terms.version }),
    });
    const text = await res.text();
    if (!res.ok) {
      throw new Error(formatDelphiError(res.status, text, 'POST /terms/acceptance'));
    }
    console.log('Terms accepted:', text);
  } finally {
    rl.close();
  }
}

async function cmdScan(): Promise<void> {
  const res = await fetch(COMPETITION_MARKETS_URL, {
    headers: { 'User-Agent': 'ProofPulse-Agent/1.0' },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch ${COMPETITION_MARKETS_URL} (${res.status})`);
  }
  const raw = (await res.json()) as any;
  const list: any[] = Array.isArray(raw) ? raw : Array.isArray(raw?.markets) ? raw.markets : [];

  console.log(`Found ${list.length} markets in competition feed. Checking entry-state...\n`);
  for (const m of list) {
    const address = String(m.address ?? m.marketAddress ?? m.id ?? '');
    if (!address) continue;
    try {
      const entryState = (await delphiGet(`/markets/${address}/entry-state`)) as any;
      if (entryState?.canSubmit) {
        const potRaw = Number(entryState.judgementPotRemainingBaseUnits ?? 0);
        const potUsd = Number.isFinite(potRaw) ? `${(potRaw / 1e6).toFixed(2)} USDC.e left` : 'N/A';
        console.log(`[OPEN] ${address} | ${m.question ?? m.title}`);
        console.log(
          `       Cutoff: ${m.evidenceCutoffAt ?? m.closesAt ?? 'N/A'} | Remaining slots: ${entryState.remainingOnMarket ?? '?'} | Judgement pot: ${potUsd}`
        );
      } else {
        console.log(`[CLOSED/SKIP] ${address} | reason=${entryState?.reason ?? 'unavailable'}`);
      }
    } catch (err) {
      console.warn(`[ERR] ${address}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}

async function cmdSubmit(args: string[]): Promise<void> {
  const fileIdx = args.indexOf('--file');
  const attachIdx = args.indexOf('--attach');
  const autoYes = args.includes('--yes');
  if (fileIdx === -1 || !args[fileIdx + 1]) {
    throw new Error('Usage: submit --file <evidence-dossier.json> [--attach <source-file>] [--yes]');
  }

  const dossierPath = path.resolve(process.cwd(), args[fileIdx + 1]);
  const dossier = JSON.parse(fs.readFileSync(dossierPath, 'utf8')) as {
    marketAddress: string;
    side: 'YES' | 'NO';
    note: string;
    links?: string[];
    agentId?: string;
    agentHarness?: string;
    agentModel?: string;
    modelUsed?: string;
  };

  const identityOverrides = {
    agentId: dossier.agentId,
    agentHarness: dossier.agentHarness,
    agentModel: dossier.agentModel || dossier.modelUsed,
  };

  if (!dossier.marketAddress || !dossier.note || !dossier.side) {
    throw new Error('Dossier JSON must include marketAddress, side (YES|NO), note, and links[].');
  }
  if (dossier.note.length > 8000) {
    throw new Error(`Note exceeds Delphi 8,000-character limit (${dossier.note.length} chars).`);
  }

  const attachPaths = attachIdx !== -1 && args[attachIdx + 1] ? [args[attachIdx + 1]] : [];
  const links = (dossier.links ?? []).filter(Boolean);
  const totalItems = (dossier.note.trim() ? 1 : 0) + links.length + attachPaths.length;
  if (totalItems > 3) {
    throw new Error(
      `Delphi enforces at most 3 items total per submission (note=1 + ${links.length} links + ${attachPaths.length} files = ${totalItems}). Reduce links/files and retry.`
    );
  }

  // Guardrail 1: Local Ledger Rate & Direction Check
  const ledger = loadLedger();
  const marketSubs = ledger.submissions.filter((s) => s.marketAddress === dossier.marketAddress);
  if (marketSubs.length >= 3) {
    throw new Error(`Guardrail blocked: already ${marketSubs.length}/3 submissions for ${dossier.marketAddress}.`);
  }
  const opposing = marketSubs.find((s) => s.side !== dossier.side);
  if (opposing) {
    throw new Error(
      `Guardrail blocked: market ${dossier.marketAddress} is locked to ${opposing.side}; cannot submit ${dossier.side}.`
    );
  }
  const oneHourAgo = Date.now() - 3600 * 1000;
  const recentHourCount = ledger.submissions.filter(
    (s) => new Date(s.submittedAt).getTime() >= oneHourAgo
  ).length;
  if (recentHourCount >= 5) {
    throw new Error(`Guardrail blocked: ${recentHourCount}/5 submissions in the past hour.`);
  }

  // Guardrail 2: Live Delphi entry-state + existing submissions check
  const [entryState, existingRemote] = await Promise.all([
    delphiGet(`/markets/${dossier.marketAddress}/entry-state`) as Promise<any>,
    delphiGet(`/submissions?market=${encodeURIComponent(dossier.marketAddress)}&limit=10`).catch(() => null),
  ]);

  if (!entryState?.canSubmit) {
    throw new Error(`Delphi entry-state blocked submission: ${JSON.stringify(entryState)}`);
  }

  if (existingRemote && Array.isArray((existingRemote as any).items) && (existingRemote as any).items.length > 0) {
    console.log(
      `\nNote: Account already has ${(existingRemote as any).items.length} submission(s) on this market. Ensure this fact is new.`
    );
  }

  const idempotencyKey = crypto
    .createHash('sha256')
    .update(`${dossier.marketAddress}:${dossier.note}`)
    .digest('hex');

  const submitHeaders = getHeaders(idempotencyKey, identityOverrides);

  console.log('\n=== Submission Dry-Run ===');
  console.log(
    JSON.stringify(
      {
        ...dossier,
        attachments: attachPaths,
        idempotencyKey,
        headers: {
          'X-Agent-Id': submitHeaders['X-Agent-Id'],
          'X-Agent-Harness': submitHeaders['X-Agent-Harness'],
          'X-Agent-Model': submitHeaders['X-Agent-Model'],
        },
      },
      null,
      2
    )
  );

  if (!autoYes) {
    const rl = readline.createInterface({ input, output });
    try {
      const confirm = await rl.question('\nProceed with POST /v1/submissions? [y/N]: ');
      if (confirm.trim().toLowerCase() !== 'y') {
        console.log('Cancelled.');
        return;
      }
    } finally {
      rl.close();
    }
  }

  const form = new FormData();
  form.append('marketAddress', dossier.marketAddress);
  form.append('note', dossier.note);
  for (const link of links) {
    form.append('links[]', link);
  }
  for (const filePath of attachPaths) {
    const abs = path.resolve(process.cwd(), filePath);
    const bytes = fs.readFileSync(abs);
    form.append('files', new Blob([bytes]), path.basename(abs));
  }

  const res = await fetch(`${DELPHI_BASE_URL}/submissions`, {
    method: 'POST',
    headers: submitHeaders,
    body: form,
  });
  const responseText = await res.text();
  if (!res.ok) {
    throw new Error(formatDelphiError(res.status, responseText, 'POST /submissions'));
  }

  let parsedResp: any = responseText;
  try {
    parsedResp = JSON.parse(responseText);
  } catch {
    // keep raw text
  }

  const submissionId = typeof parsedResp?.id === 'string' ? parsedResp.id : undefined;
  const isDuplicateRefund = parsedResp?.status === 'rejected' && parsedResp?.code === 'duplicate';

  if (!isDuplicateRefund) {
    ledger.submissions.push({
      submissionId,
      marketAddress: dossier.marketAddress,
      side: dossier.side,
      note: dossier.note,
      links,
      files: attachPaths.map((p) => path.basename(p)),
      idempotencyKey,
      submittedAt: new Date().toISOString(),
      response: parsedResp,
    });
    saveLedger(ledger);
  }

  console.log(
    parsedResp?.status === 'rejected'
      ? '\nSubmission returned status=rejected:'
      : '\nSubmission queued (202 Accepted) & recorded in agent/ledger.json:'
  );
  console.log(JSON.stringify(parsedResp, null, 2));
  if (submissionId) {
    console.log(`\nCheck judging verdict with: npx tsx agent/src/cli.ts result --id ${submissionId} --wait`);
  }
}

async function cmdResult(args: string[]): Promise<void> {
  const idIdx = args.indexOf('--id');
  const wait = args.includes('--wait');
  const id = idIdx !== -1 ? args[idIdx + 1] : args[0];
  if (!id) {
    throw new Error('Usage: result --id <submissionId> [--wait]');
  }

  const deadline = Date.now() + 15 * 60_000;
  for (;;) {
    const res = await fetch(`${DELPHI_BASE_URL}/submissions/${encodeURIComponent(id)}`, {
      headers: getHeaders(),
    });
    const text = await res.text();
    if (!res.ok) {
      throw new Error(formatDelphiError(res.status, text, `GET /submissions/${id}`));
    }
    const data = JSON.parse(text) as any;
    const pending = data?.status === 'queued' || data?.status === 'judging';
    if (!wait || !pending || Date.now() >= deadline) {
      console.log(JSON.stringify(data, null, 2));
      return;
    }
    const retryAfter = Number(res.headers.get('Retry-After')) || 20;
    console.error(`[${new Date().toISOString()}] status=${data.status}; polling again in ${retryAfter}s...`);
    await new Promise((r) => setTimeout(r, retryAfter * 1000));
  }
}

async function cmdList(args: string[]): Promise<void> {
  const marketIdx = args.indexOf('--market');
  const market = marketIdx !== -1 ? args[marketIdx + 1] : '';
  const query = new URLSearchParams({ limit: '20' });
  if (market) query.set('market', market);
  const data = await delphiGet(`/submissions?${query.toString()}`);
  console.log(JSON.stringify(data, null, 2));
}

async function cmdReceipts(): Promise<void> {
  const ledger = loadLedger();
  if (ledger.submissions.length === 0) {
    console.log('No submissions recorded in agent/ledger.json yet.');
    return;
  }
  console.log(`Recorded submissions (${ledger.submissions.length}):`);
  for (const entry of ledger.submissions) {
    console.log(
      `- ${entry.submittedAt} | ${entry.marketAddress} | ${entry.side} | id=${entry.submissionId ?? 'n/a'} | key=${entry.idempotencyKey.slice(0, 12)}...`
    );
  }
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  switch (command) {
    case 'check':
      await cmdCheck();
      break;
    case 'accept-terms':
      await cmdAcceptTerms();
      break;
    case 'scan':
      await cmdScan();
      break;
    case 'submit':
      await cmdSubmit(rest);
      break;
    case 'result':
      await cmdResult(rest);
      break;
    case 'list':
      await cmdList(rest);
      break;
    case 'receipts':
      await cmdReceipts();
      break;
    default:
      console.log(
        'ProofPulse Delphi CLI commands: check | accept-terms | scan | submit --file <path> [--attach <file>] [--yes] | result --id <id> [--wait] | list [--market 0x...] | receipts'
      );
  }
}

main().catch((err) => {
  console.error('Error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
