import dotenv from 'dotenv';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

dotenv.config({ path: path.resolve(process.cwd(), 'agent/.env') });

const DELPHI_BASE_URL = 'https://delphi.fyi/v1';
const COMPETITION_MARKETS_URL = 'https://competition.delphi.fyi/markets.json';
const LEDGER_PATH = path.resolve(process.cwd(), 'agent/ledger.json');

interface LedgerEntry {
  marketAddress: string;
  side: 'YES' | 'NO';
  note: string;
  links: string[];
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
    throw new Error('Missing DELPHI_API_ACCESS_KEY in agent/.env');
  }
  return key;
}

function getHeaders(idempotencyKey?: string): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${getApiKey()}`,
    'X-Agent-Id': process.env.AGENT_ID || 'proofpulse-miner-01',
    'X-Agent-Harness': process.env.AGENT_HARNESS || 'proofpulse-cli',
    'X-Agent-Model': process.env.AGENT_MODEL || 'gemini-4-hydrogen',
  };
  if (idempotencyKey) {
    headers['Idempotency-Key'] = idempotencyKey;
  }
  return headers;
}

async function delphiGet(endpoint: string): Promise<unknown> {
  const res = await fetch(`${DELPHI_BASE_URL}${endpoint}`, {
    headers: getHeaders(),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`GET ${endpoint} failed (${res.status}): ${text}`);
  }
  return JSON.parse(text);
}

async function cmdCheck(): Promise<void> {
  const [limits, terms] = await Promise.all([
    delphiGet('/limits'),
    delphiGet('/terms'),
  ]);
  console.log('=== Delphi Limits ===');
  console.log(JSON.stringify(limits, null, 2));
  console.log('\n=== Delphi Terms ===');
  console.log(JSON.stringify(terms, null, 2));

  const ledger = loadLedger();
  const uniqueMarkets = new Set(ledger.submissions.map((s) => s.marketAddress));
  console.log(`\nLocal Ledger: ${ledger.submissions.length} submissions across ${uniqueMarkets.size} markets.`);
  console.log('Competition qualification target: >= 10 judged submissions across >= 3 markets.');
}

async function cmdAcceptTerms(): Promise<void> {
  const rl = readline.createInterface({ input, output });
  try {
    const answer = await rl.question('Accept Delphi Evidence API Terms of Use? [y/N]: ');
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
      body: JSON.stringify({ accepted: true }),
    });
    const text = await res.text();
    if (!res.ok) {
      throw new Error(`POST /terms/acceptance failed (${res.status}): ${text}`);
    }
    console.log('Terms accepted:', text);
  } finally {
    rl.close();
  }
}

async function cmdScan(): Promise<void> {
  const res = await fetch(COMPETITION_MARKETS_URL);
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
        console.log(`[OPEN] ${address} | ${m.question ?? m.title}`);
        console.log(`       Cutoff: ${m.cutoffTime ?? m.closeTime ?? 'N/A'} | Pool: ${m.rewardPool ?? 'N/A'}`);
      }
    } catch (err) {
      console.warn(`[SKIP] ${address}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}

async function cmdSubmit(args: string[]): Promise<void> {
  const fileIdx = args.indexOf('--file');
  const autoYes = args.includes('--yes');
  if (fileIdx === -1 || !args[fileIdx + 1]) {
    throw new Error('Usage: submit --file <evidence-dossier.json> [--yes]');
  }

  const dossierPath = path.resolve(process.cwd(), args[fileIdx + 1]);
  const dossier = JSON.parse(fs.readFileSync(dossierPath, 'utf8')) as {
    marketAddress: string;
    side: 'YES' | 'NO';
    note: string;
    links: string[];
  };

  if (!dossier.marketAddress || !dossier.note || !dossier.side) {
    throw new Error('Dossier JSON must include marketAddress, side (YES|NO), note, and links[].');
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

  // Guardrail 2: Live Delphi entry-state check
  const entryState = (await delphiGet(`/markets/${dossier.marketAddress}/entry-state`)) as any;
  if (!entryState?.canSubmit) {
    throw new Error(`Delphi entry-state blocked submission: ${JSON.stringify(entryState)}`);
  }

  const idempotencyKey = crypto
    .createHash('sha256')
    .update(`${dossier.marketAddress}:${dossier.note}`)
    .digest('hex');

  console.log('\n=== Submission Dry-Run ===');
  console.log(JSON.stringify({ ...dossier, idempotencyKey }, null, 2));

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
  for (const link of dossier.links ?? []) {
    form.append('links[]', link);
  }

  const res = await fetch(`${DELPHI_BASE_URL}/submissions`, {
    method: 'POST',
    headers: getHeaders(idempotencyKey),
    body: form,
  });
  const responseText = await res.text();
  if (!res.ok) {
    throw new Error(`POST /submissions failed (${res.status}): ${responseText}`);
  }

  let parsedResp: unknown = responseText;
  try {
    parsedResp = JSON.parse(responseText);
  } catch {
    // keep raw text
  }

  ledger.submissions.push({
    marketAddress: dossier.marketAddress,
    side: dossier.side,
    note: dossier.note,
    links: dossier.links ?? [],
    idempotencyKey,
    submittedAt: new Date().toISOString(),
    response: parsedResp,
  });
  saveLedger(ledger);
  console.log('\nSubmission accepted & recorded in agent/ledger.json:');
  console.log(JSON.stringify(parsedResp, null, 2));
}

async function cmdReceipts(): Promise<void> {
  const ledger = loadLedger();
  if (ledger.submissions.length === 0) {
    console.log('No submissions recorded in agent/ledger.json yet.');
    return;
  }
  console.log(`Recorded submissions (${ledger.submissions.length}):`);
  for (const entry of ledger.submissions) {
    console.log(`- ${entry.submittedAt} | ${entry.marketAddress} | ${entry.side} | key=${entry.idempotencyKey.slice(0, 12)}...`);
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
    case 'receipts':
      await cmdReceipts();
      break;
    default:
      console.log('ProofPulse Delphi CLI commands: check | accept-terms | scan | submit --file <path> [--yes] | receipts');
  }
}

main().catch((err) => {
  console.error('Error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
