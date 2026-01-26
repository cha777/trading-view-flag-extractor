import cliProgress from 'cli-progress';
import sharp from 'sharp';
import { Readable } from 'node:stream';
import fs from 'node:fs';
import path from 'node:path';

export const logosDir = path.join(__dirname, '../out');

// Create a single bar + ETA + percentage
export const getProgressBar = () => {
  const progressBar = new cliProgress.SingleBar(
    {
      format: 'Downloading logos |{bar}| {percentage}% | {value}/{total} | ETA: {eta}s | {symbol}',
      barCompleteChar: '=',
      barIncompleteChar: '-',
      hideCursor: true,
    },
    cliProgress.Presets.shades_classic,
  );
  return progressBar;
};

export async function getAllSymbols(exchange: string) {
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

export async function downloadLogo(url: string, filePath: string): Promise<void> {
  try {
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
  } catch (err) {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    throw err;
  }
}

export async function generateCompositeLogo(imagesDir: string, outputFilePath: string) {
  const tileSize = 100;

  const files = fs
    .readdirSync(imagesDir)
    .filter((file) => file.endsWith('.png'))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  const columns = Math.ceil(Math.sqrt(files.length));
  const rows = Math.ceil(files.length / columns);

  // create blank canvas
  const collage = sharp({
    create: {
      width: columns * tileSize,
      height: rows * tileSize,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  });

  // position each image
  const composites = await Promise.all(
    files.map(async (file, index) => {
      const x = (index % columns) * tileSize;
      const y = Math.floor(index / columns) * tileSize;

      const buffer = await sharp(path.join(imagesDir, file))
        .resize(tileSize, tileSize, {
          fit: 'fill', // safe for 1:1 images
        })
        .png()
        .toBuffer();

      return {
        input: buffer,
        left: x,
        top: y,
      };
    }),
  );

  await collage.composite(composites).png().toFile(outputFilePath);

  console.log('✅ Collage created:', outputFilePath);
}
