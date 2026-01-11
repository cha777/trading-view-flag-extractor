import cron from 'node-cron';
import cliProgress from 'cli-progress';
import { Readable } from 'node:stream';
import fs from 'node:fs';
import path from 'node:path';

type SymbolData = {
  key: string;
  name: string;
  logoid: string;
};

const logosDir = path.join(__dirname, 'out');

// Create a single bar + ETA + percentage
const progressBar = new cliProgress.SingleBar(
  {
    format: 'Downloading logos |{bar}| {percentage}% | {value}/{total} | ETA: {eta}s | {symbol}',
    barCompleteChar: '=',
    barIncompleteChar: '-',
    hideCursor: true,
  },
  cliProgress.Presets.shades_classic
);

async function getAllSymbols(exchange: string) {
  const symbols: SymbolData[] = [];
  const pageSize = 100;
  let pageStart = 0;
  let totalCount = Infinity;

  while (totalCount > symbols.length) {
    const response = await fetch(`https://scanner.tradingview.com/${exchange}/scan`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        filter: [],
        options: {
          lang: 'en',
        },
        symbols: {
          query: {
            types: [],
          },
          tickers: [],
        },
        columns: ['logoid', 'name'],
        sort: {
          sortBy: 'name',
          sortOrder: 'asc',
        },
        range: [pageStart, pageStart + pageSize],
      }),
    });

    if (!response.ok) {
      throw new Error(`Error fetching symbols: ${response.statusText}`);
    }

    const result = (await response.json()) as {
      totalCount: number;
      data: { s: string; d: (string | number)[] }[];
    };

    result.data.forEach((item) => {
      symbols.push({
        key: (item.s as string).split(':')[1] as string,
        name: item.d[1] as string,
        logoid: item.d[0] as string,
      });
    });

    totalCount = result.totalCount;
    pageStart = symbols.length;
  }

  return symbols;
}

async function downloadLogo(exchange: string, symbol: SymbolData, variant: 'small' | 'big' = 'big') {
  const filePath = path.join(logosDir, exchange, variant, `${symbol.key}.svg`);

  try {
    const url = `https://s3-symbol-logo.tradingview.com/${symbol.logoid}${variant === 'big' ? '--big' : ''}.svg`;

    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`HTTP error ${response.status} - ${response.statusText}`);
    }

    if (!response.body) {
      throw new Error('Response has no body');
    }

    const nodeStream = Readable.fromWeb(response.body);
    const fileStream = fs.createWriteStream(filePath);

    await new Promise((resolve, reject) => {
      nodeStream.pipe(fileStream);
      nodeStream.on('error', reject);
      fileStream.on('finish', resolve);
      fileStream.on('error', reject);
    });

    return true;
  } catch (err) {
    console.error(`\nFailed to download logo for ${symbol.key}: ${(err as Error).message}`);

    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    return false;
  }
}

async function runWeeklyJob() {
  console.log(`Weekly job started: ${new Date().toISOString()}`);

  try {
    const exchange = 'ksa';
    const symbols = await getAllSymbols(exchange);
    console.log(`Found ${symbols.length} symbols to process`);

    const smallLogosDir = path.join(logosDir, exchange, 'small');
    const bigLogosDir = path.join(logosDir, exchange, 'big');

    if (!fs.existsSync(smallLogosDir)) {
      fs.mkdirSync(smallLogosDir, { recursive: true });
    }
    if (!fs.existsSync(bigLogosDir)) {
      fs.mkdirSync(bigLogosDir, { recursive: true });
    }

    // Initialize progress bar
    progressBar.start(symbols.length, 0, { symbol: 'Starting...' });

    let completed = 0;

    for (const sym of symbols) {
      const successSmall = await downloadLogo(exchange, sym, 'small');
      const successBig = await downloadLogo(exchange, sym, 'big');

      if (successSmall && successBig) completed++;

      // Update progress
      progressBar.update(completed, { symbol: sym.name });

      //   await new Promise((r) => setTimeout(r, 100)); // rate limit delay
    }

    progressBar.stop();
    console.log(`\nCompleted! Successfully downloaded ${completed}/${symbols.length} logos`);
  } catch (err) {
    progressBar.stop();
    console.error('Job failed:', (err as Error).message);
  }
}

// Schedule: every Friday at midnight
cron.schedule('0 0 * * 5', runWeeklyJob);

// Run once immediately for testing
// runWeeklyJob();

console.log('Script started. Weekly job scheduled for Fridays 00:00.');
