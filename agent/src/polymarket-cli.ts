import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { ClobClient, OrderType, Side } from '@polymarket/clob-client';
import { Wallet } from 'ethers';

dotenv.config({ path: path.resolve(process.cwd(), 'agent/.env') });
dotenv.config();

const CLOB_HOST = 'https://clob.polymarket.com';
const CHAIN_ID = 137; // Polygon Mainnet
const POLY_LEDGER_PATH = path.resolve(process.cwd(), 'agent/polymarket-ledger.json');

interface PolymarketOrderFile {
  conditionId: string;
  tokenId: string;
  side: 'BUY' | 'SELL';
  outcome: 'YES' | 'NO';
  price: number;
  sizeUsdc: number;
  negRisk?: boolean;
  tickSize?: string;
  thesis?: string;
  sha256?: string;
}

function getSigner(): Wallet {
  const pk = process.env.POLYMARKET_PRIVATE_KEY;
  if (!pk || pk.includes('your_polygon_private_key')) {
    throw new Error('Missing POLYMARKET_PRIVATE_KEY in agent/.env');
  }
  return new Wallet(pk);
}

async function getAuthedClobClient(): Promise<ClobClient> {
  const signer = getSigner();
  const sigType = Number(process.env.POLYMARKET_SIGNATURE_TYPE || '0');
  const funder = process.env.POLYMARKET_FUNDER_ADDRESS || undefined;

  const baseClient = new ClobClient(CLOB_HOST, CHAIN_ID, signer);
  const apiCreds = await baseClient.createOrDeriveApiKey();

  return new ClobClient(
    CLOB_HOST,
    CHAIN_ID,
    signer,
    apiCreds,
    sigType,
    funder
  );
}

async function cmdBook(args: string[]): Promise<void> {
  const tokenIdx = args.indexOf('--token');
  const tokenId = tokenIdx !== -1 ? args[tokenIdx + 1] : args[0];
  if (!tokenId) {
    throw new Error('Usage: book --token <clobTokenId>');
  }

  const res = await fetch(`${CLOB_HOST}/book?token_id=${encodeURIComponent(tokenId)}`);
  if (!res.ok) {
    throw new Error(`CLOB /book failed (${res.status})`);
  }
  const book = await res.json();
  console.log(JSON.stringify(book, null, 2));
}

async function cmdOrders(): Promise<void> {
  const client = await getAuthedClobClient();
  const openOrders = await client.getOpenOrders();
  console.log('=== Open Polymarket CLOB Orders ===');
  console.log(JSON.stringify(openOrders, null, 2));
}

async function cmdOrder(args: string[]): Promise<void> {
  const fileIdx = args.indexOf('--file');
  const autoYes = args.includes('--yes');
  if (fileIdx === -1 || !args[fileIdx + 1]) {
    throw new Error('Usage: order --file <polymarket-order.json> [--yes]');
  }

  const filePath = path.resolve(process.cwd(), args[fileIdx + 1]);
  const orderSpec = JSON.parse(fs.readFileSync(filePath, 'utf8')) as PolymarketOrderFile;

  if (!orderSpec.tokenId || !orderSpec.price || !orderSpec.sizeUsdc) {
    throw new Error('Order file must contain tokenId, price, and sizeUsdc.');
  }

  const maxOrderUsdc = Number(process.env.POLYMARKET_MAX_ORDER_USDC || '25');
  if (orderSpec.sizeUsdc > maxOrderUsdc) {
    throw new Error(
      `Guardrail blocked: sizeUsdc ($${orderSpec.sizeUsdc}) exceeds POLYMARKET_MAX_ORDER_USDC ($${maxOrderUsdc}).`
    );
  }

  if (orderSpec.price <= 0 || orderSpec.price >= 1) {
    throw new Error(`Invalid limit price ${orderSpec.price}. Must be between 0.01 and 0.99.`);
  }

  const shares = Math.floor((orderSpec.sizeUsdc / orderSpec.price) * 100) / 100;

  console.log('\n=== Polymarket CLOB Order Dry-Run ===');
  console.log(
    JSON.stringify(
      {
        tokenId: orderSpec.tokenId,
        outcome: orderSpec.outcome,
        side: orderSpec.side || 'BUY',
        limitPrice: orderSpec.price,
        sizeUsdc: orderSpec.sizeUsdc,
        shares,
        negRisk: Boolean(orderSpec.negRisk),
        tickSize: orderSpec.tickSize || '0.01',
        sha256: orderSpec.sha256,
      },
      null,
      2
    )
  );

  if (!autoYes) {
    const rl = readline.createInterface({ input, output });
    try {
      const confirm = await rl.question('\nSign and post GTC limit order to Polymarket CLOB? [y/N]: ');
      if (confirm.trim().toLowerCase() !== 'y') {
        console.log('Cancelled.');
        return;
      }
    } finally {
      rl.close();
    }
  }

  const client = await getAuthedClobClient();
  const response = await client.createAndPostOrder(
    {
      tokenID: orderSpec.tokenId,
      price: orderSpec.price,
      side: orderSpec.side === 'SELL' ? Side.SELL : Side.BUY,
      size: shares,
    },
    {
      tickSize: (orderSpec.tickSize || '0.01') as any,
      negRisk: Boolean(orderSpec.negRisk),
    },
    OrderType.GTC
  );

  const ledger = fs.existsSync(POLY_LEDGER_PATH)
    ? JSON.parse(fs.readFileSync(POLY_LEDGER_PATH, 'utf8'))
    : { orders: [] };

  ledger.orders.push({
    postedAt: new Date().toISOString(),
    orderSpec,
    response,
  });
  fs.mkdirSync(path.dirname(POLY_LEDGER_PATH), { recursive: true });
  fs.writeFileSync(POLY_LEDGER_PATH, JSON.stringify(ledger, null, 2), 'utf8');

  console.log('\nOrder posted and recorded in agent/polymarket-ledger.json:');
  console.log(JSON.stringify(response, null, 2));
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  switch (command) {
    case 'book':
      await cmdBook(rest);
      break;
    case 'orders':
      await cmdOrders();
      break;
    case 'order':
      await cmdOrder(rest);
      break;
    default:
      console.log(
        'ProofPulse Polymarket CLOB CLI commands: book --token <id> | orders | order --file <polymarket-order.json> [--yes]'
      );
  }
}

main().catch((err) => {
  console.error('Error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
