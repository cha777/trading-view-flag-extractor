import fs from 'node:fs';
import path from 'node:path';
import { downloadLogo, getAllSymbols, getProgressBar, logosDir } from '../utils';

async function _downloadLogo(exchange: string, symbol: SymbolData, variant: 'small' | 'big' = 'big') {
  const filePath = path.join(logosDir, exchange, variant, `${symbol.key}.svg`);

  try {
    const url = `https://s3-symbol-logo.tradingview.com/${symbol.logoid}${variant === 'big' ? '--big' : ''}.svg`;
    await downloadLogo(url, filePath);
    return true;
  } catch (err) {
    console.error(`\nError preparing to download logo for ${symbol.key}:`, (err as Error).message);
    return false;
  }
}

export async function execute() {
  const progressBar = getProgressBar();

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
    const failedList = [];

    for (const sym of symbols) {
      const successSmall = await _downloadLogo(exchange, sym, 'small');
      const successBig = await _downloadLogo(exchange, sym, 'big');

      if (successSmall && successBig) {
        completed++;
      } else {
        failedList.push(sym.key);
      }

      // Update progress
      progressBar.update(completed, { symbol: sym.name });

      //   await new Promise((r) => setTimeout(r, 100)); // rate limit delay
    }

    progressBar.stop();
    console.log(`\nCompleted! Successfully downloaded ${completed}/${symbols.length} logos`);

    if (failedList.length > 0) {
      console.warn('Failed to download logos for the following symbols:', failedList.join(', '));
    }
  } catch (err) {
    progressBar.stop();
    console.error('Job failed:', (err as Error).message);
  }
}
