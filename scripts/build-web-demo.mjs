import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const DEFAULT_DEMO_PUBLIC_URL =
  'https://petebiggam357.github.io/xrpl-command-center/demo/';

/**
 * Ensures static HTML produced by Vite uses relative `./` asset URLs so it loads
 * cleanly under any GitHub Pages subpath (e.g. `/xrpl-command-center/demo/`).
 */
export function rewriteHtmlForStaticDemo(html) {
  let out = String(html ?? '');

  // Rewrite root-relative Vite asset references (`/assets/...` -> `./assets/...`)
  out = out.replace(/(["'])\/assets\//g, '$1./assets/');
  out = out.replace(/(href|src)=(["'])\/(?!\/|https?:|data:)([^"']+)\2/gi, '$1=$2./$3$2');

  // Inject web-preview metadata marker if missing
  if (!/name=["']xrpl-web-demo["']/i.test(out) && /<\/head>/i.test(out)) {
    out = out.replace(
      /<\/head>/i,
      '  <meta name="xrpl-web-demo" content="true" />\n  </head>'
    );
  }

  return out;
}

function copyDirRecursive(srcDir, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  let count = 0;

  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);

    if (entry.isDirectory()) {
      count += copyDirRecursive(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
      count += 1;
    }
  }

  return count;
}

/**
 * Copies the Vite `dist/` bundle into `docs/demo/` with relative `./` static paths.
 */
export function buildWebDemo(options = {}) {
  const distDir = path.resolve(options.distDir ?? 'dist');
  const outDir = path.resolve(options.outDir ?? path.join('docs', 'demo'));
  const autoBuild = options.autoBuild ?? false;

  const distIndex = path.join(distDir, 'index.html');
  if (!fs.existsSync(distIndex)) {
    if (autoBuild) {
      execSync('npx vite build --base ./', { stdio: 'inherit' });
    } else {
      throw new Error(
        `Missing Vite bundle at ${distIndex}. Run "npm run build:renderer" first.`
      );
    }
  }

  if (!fs.existsSync(distIndex)) {
    throw new Error(`Vite build did not produce ${distIndex}.`);
  }

  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  const filesCopied = copyDirRecursive(distDir, outDir);
  const outIndex = path.join(outDir, 'index.html');
  const rawHtml = fs.readFileSync(outIndex, 'utf8');
  const safeHtml = rewriteHtmlForStaticDemo(rawHtml);
  fs.writeFileSync(outIndex, safeHtml, 'utf8');

  return {
    distDir,
    outDir,
    indexHtmlPath: outIndex,
    filesCopied,
    publicUrl: options.publicUrl ?? DEFAULT_DEMO_PUBLIC_URL,
  };
}

const isCliEntry =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isCliEntry) {
  const noBuild = process.argv.includes('--no-build');
  const result = buildWebDemo({ autoBuild: !noBuild });
  console.log(
    `[build-web-demo] Copied ${result.filesCopied} files from ${result.distDir} -> ${result.outDir}`
  );
  console.log(`[build-web-demo] Ready for GitHub Pages preview: ${result.publicUrl}`);
}
