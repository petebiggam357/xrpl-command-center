import fs from 'node:fs';
import path from 'node:path';

const binName = process.platform === 'win32' ? 'xrpl-vault-sidecar.exe' : 'xrpl-vault-sidecar';
const staleOtherName = process.platform === 'win32' ? 'xrpl-vault-sidecar' : 'xrpl-vault-sidecar.exe';
const srcPath = path.resolve('rust-vault', 'target', 'release', binName);
const destDir = path.resolve('build', 'bin');
const destPath = path.join(destDir, binName);
const staleOtherPath = path.join(destDir, staleOtherName);

fs.mkdirSync(destDir, { recursive: true });

// Avoid bundling cross-OS binaries into extraResources
if (fs.existsSync(staleOtherPath)) {
  try {
    fs.unlinkSync(staleOtherPath);
  } catch {
    // ignore
  }
}

if (fs.existsSync(srcPath)) {
  fs.copyFileSync(srcPath, destPath);
  if (process.platform !== 'win32') {
    fs.chmodSync(destPath, 0o755);
  }
  const sizeKb = (fs.statSync(destPath).size / 1024).toFixed(1);
  console.log(`[stage-sidecar] Staged ${binName} (${sizeKb} KB) -> build/bin/${binName}`);
} else {
  console.log(`[stage-sidecar] Rust release binary not found at ${srcPath} (run "npm run build:rust" to bundle native Rust vault)`);
}
