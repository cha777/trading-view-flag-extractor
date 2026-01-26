import fs from 'node:fs';
import path from 'node:path';

import { downloadLogo, generateCompositeLogo, getAllSymbols, getProgressBar, logosDir } from '../utils';

const logosDirPath = path.join(logosDir, 'tadawul');

export async function execute() {
  if (!fs.existsSync(logosDirPath)) {
    fs.mkdirSync(logosDirPath, { recursive: true });
  }

  const progressBar = getProgressBar();

  try {
    const symbols = await getAllSymbols('ksa');
    console.log(`Found ${symbols.length} symbols to process`);

    // Initialize progress bar
    progressBar.start(symbols.length, 0, { symbol: 'Starting...' });

    let completed = 0;
    const failedList = [];

    for (const sym of symbols) {
      const isSuccessful = await _downloadLogo(sym);

      if (isSuccessful) {
        completed++;
      } else {
        failedList.push(sym.key);
      }

      // Update progress
      progressBar.update(completed, { symbol: sym.key });
      //   await new Promise((r) => setTimeout(r, 100)); // rate limit delay
    }

    progressBar.stop();
    console.log(`\nCompleted! Successfully downloaded ${completed}/${symbols.length} logos`);

    if (failedList.length > 0) {
      console.warn('Failed to download logos for the following symbols:', failedList.join(', '));
    }

    await generateCompositeLogo(logosDirPath, path.join(logosDirPath, 'ksa_logos_collage.png'));
  } catch (err) {
    progressBar.stop();
    console.error('Job failed:', (err as Error).message);
  }
}

async function _downloadLogo(symbol: SymbolData) {
  const filePath = path.join(logosDirPath, `${symbol.key}.png`);

  try {
    const url = `https://www.tadawulgroup.sa/Resources/SEMOBILELOGOS/${symbol.key}.png`;
    await downloadLogo(url, filePath);
    return true;
  } catch (err) {
    console.error(`\nError preparing to download logo for ${symbol.name}:`, (err as Error).message);
    return false;
  }
}
