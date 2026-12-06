import { type ChildProcessWithoutNullStreams, spawn } from 'node:child_process';
import fsSync from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import type { VaultStatus, WalletAccountPublic, WalletAlgorithm } from '../src/shared/types';

interface PendingCall {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
}

interface SidecarResponse {
  id: number;
  ok: boolean;
  result?: unknown;
  error?: string;
}

export function resolveRustSidecarBinaryPath(isPackaged: boolean, resourcesPath?: string): string | null {
  const binName = process.platform === 'win32' ? 'xrpl-vault-sidecar.exe' : 'xrpl-vault-sidecar';
  const candidates: string[] = [];

  if (isPackaged && resourcesPath) {
    candidates.push(path.join(resourcesPath, binName));
    candidates.push(path.join(resourcesPath, 'bin', binName));
  }
  candidates.push(path.resolve(process.cwd(), 'rust-vault', 'target', 'release', binName));
  candidates.push(path.resolve(process.cwd(), 'rust-vault', 'target', 'debug', binName));
  candidates.push(path.resolve(__dirname, '..', 'rust-vault', 'target', 'release', binName));

  for (const candidate of candidates) {
    if (fsSync.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

export class RustVaultSidecarClient {
  private proc: ChildProcessWithoutNullStreams | null = null;
  private rl: readline.Interface | null = null;
  private seq = 1;
  private pending = new Map<number, PendingCall>();
  private shuttingDown = false;
  private restartCount = 0;
  private lastRestartAt = 0;
  private restartTimer: NodeJS.Timeout | null = null;
  private lastSpawnError: string | null = null;
  private lastStderr = '';
  private spawnedAt = 0;
  private unavailable = false;

  constructor(
    private readonly binaryPath: string,
    private readonly storageDir: string
  ) {}

  public isRunning(): boolean {
    return Boolean(
      this.proc &&
        !this.proc.killed &&
        this.proc.exitCode === null &&
        this.proc.stdin &&
        !this.proc.stdin.destroyed &&
        this.proc.stdin.writable
    );
  }

  public isUnavailable(): boolean {
    return this.unavailable;
  }

  public getLastError(): string | null {
    return this.lastSpawnError;
  }

  public getHealth(): { running: boolean; pid: number | null; restartCount: number; error?: string | null } {
    return {
      running: this.isRunning(),
      pid: this.proc?.pid ?? null,
      restartCount: this.restartCount,
      error: this.lastSpawnError,
    };
  }

  private rejectAllPending(reason: string): void {
    for (const [id, item] of this.pending.entries()) {
      clearTimeout(item.timer);
      item.reject(new Error(reason));
      this.pending.delete(id);
    }
  }

  public start(): void {
    if (this.isRunning() || this.unavailable) return;
    this.shuttingDown = false;
    if (this.restartTimer) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    fsSync.mkdirSync(this.storageDir, { recursive: true });
    this.spawnedAt = Date.now();
    this.lastStderr = '';

    let child: ChildProcessWithoutNullStreams;
    try {
      child = spawn(this.binaryPath, ['--vault-dir', this.storageDir], {
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      });
    } catch (err) {
      this.lastSpawnError = err instanceof Error ? err.message : 'Unable to spawn Rust vault sidecar';
      this.unavailable = true;
      this.rejectAllPending(this.lastSpawnError);
      return;
    }

    this.proc = child;
    this.rl = readline.createInterface({ input: child.stdout });

    // Prevent EPIPE / broken pipe errors on child stdio from becoming uncaught main-process exceptions on Windows/macOS/Linux
    child.stdin.on('error', (err: NodeJS.ErrnoException) => {
      const msg = `Rust vault sidecar stdin error (${err.code ?? err.message})`;
      this.lastSpawnError = msg;
      this.rejectAllPending(msg);
    });
    child.stdout.on('error', () => {
      // handled on exit/close
    });
    child.stderr.on('error', () => {
      // ignore stderr stream errors
    });
    child.stderr.on('data', (chunk: Buffer | string) => {
      this.lastStderr = `${this.lastStderr}${String(chunk)}`.slice(-400);
    });

    child.on('error', (err: NodeJS.ErrnoException) => {
      const msg = `Rust vault sidecar spawn failed (${err.code ?? err.message})`;
      this.lastSpawnError = msg;
      this.unavailable = true;
      this.proc = null;
      if (this.rl) {
        this.rl.close();
        this.rl = null;
      }
      this.rejectAllPending(msg);
    });

    this.rl.on('line', (line) => {
      if (!line.trim()) return;
      try {
        const msg = JSON.parse(line) as SidecarResponse;
        const call = this.pending.get(msg.id);
        if (!call) return;
        clearTimeout(call.timer);
        this.pending.delete(msg.id);
        if (msg.ok) {
          call.resolve(msg.result);
        } else {
          call.reject(new Error(msg.error ?? 'Rust vault sidecar error'));
        }
      } catch {
        // ignore non-JSON stderr/noise
      }
    });

    child.on('exit', (code, signal) => {
      const aliveMs = Date.now() - this.spawnedAt;
      const detail = this.lastStderr.trim()
        ? ` (${this.lastStderr.trim().slice(0, 120)})`
        : code !== null
          ? ` (exit code ${code})`
          : signal
            ? ` (signal ${signal})`
            : '';
      const exitMsg = `Rust vault sidecar exited unexpectedly${detail}`;
      if (!this.shuttingDown) {
        this.lastSpawnError = exitMsg;
      }
      this.rejectAllPending(exitMsg);
      this.proc = null;
      if (this.rl) {
        this.rl.close();
        this.rl = null;
      }

      if (!this.shuttingDown) {
        // If sidecar crashes immediately on launch (e.g. missing DLL or AV block on Windows), fail fast to Node fallback
        if (aliveMs < 1500 && code !== 0 && this.restartCount >= 1) {
          this.unavailable = true;
          return;
        }
        const now = Date.now();
        if (now - this.lastRestartAt > 60_000) {
          this.restartCount = 0;
        }
        if (this.restartCount < 3) {
          this.restartCount += 1;
          this.lastRestartAt = now;
          const delayMs = Math.min(3000, 400 * 2 ** (this.restartCount - 1));
          this.restartTimer = setTimeout(() => {
            this.restartTimer = null;
            if (!this.shuttingDown && !this.unavailable && !this.isRunning()) {
              try {
                this.start();
              } catch {
                this.unavailable = true;
              }
            }
          }, delayMs);
        } else {
          this.unavailable = true;
        }
      }
    });
  }

  public shutdown(): void {
    this.shuttingDown = true;
    if (this.restartTimer) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    if (this.rl) {
      this.rl.close();
      this.rl = null;
    }
    if (this.proc) {
      try {
        if (!this.proc.stdin.destroyed) {
          this.proc.stdin.end();
        }
        this.proc.kill();
      } catch {
        // ignore
      }
      this.proc = null;
    }
  }

  private call<T>(method: string, params: Record<string, unknown> = {}): Promise<T> {
    if (this.unavailable) {
      return Promise.reject(
        new Error(this.lastSpawnError ?? 'Rust vault sidecar is unavailable on this system')
      );
    }
    if (!this.isRunning()) {
      this.start();
    }
    return new Promise<T>((resolve, reject) => {
      if (!this.proc || !this.proc.stdin || this.proc.stdin.destroyed || !this.proc.stdin.writable) {
        reject(new Error(this.lastSpawnError ?? 'Rust vault sidecar stdin unavailable'));
        return;
      }
      const id = this.seq++;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Rust vault sidecar timeout for "${method}"`));
      }, 20_000);

      this.pending.set(id, {
        resolve: (v) => resolve(v as T),
        reject,
        timer,
      });

      const payload = `${JSON.stringify({ id, method, params })}\n`;
      try {
        this.proc.stdin.write(payload, (err) => {
          if (err) {
            const pendingItem = this.pending.get(id);
            if (pendingItem) {
              clearTimeout(pendingItem.timer);
              this.pending.delete(id);
              pendingItem.reject(new Error(`Rust vault sidecar write error: ${err.message}`));
            }
          }
        });
      } catch (err) {
        const pendingItem = this.pending.get(id);
        if (pendingItem) {
          clearTimeout(pendingItem.timer);
          this.pending.delete(id);
        }
        reject(err instanceof Error ? err : new Error('Rust vault sidecar write failed'));
      }
    });
  }

  public async getStatus(): Promise<VaultStatus> {
    const raw = await this.call<{
      initialized: boolean;
      unlocked: boolean;
      backend: 'rust-sidecar';
      kdf: string;
      pid: number;
      accounts: WalletAccountPublic[];
    }>('status');

    return {
      initialized: raw.initialized,
      unlocked: raw.unlocked,
      osKeychainAvailable: false,
      backend: 'rust-sidecar',
      kdf: raw.kdf,
      sidecarPid: raw.pid,
      accounts: raw.accounts,
    };
  }

  public async setupVault(passphrase: string): Promise<VaultStatus> {
    await this.call('setup', { passphrase });
    return this.getStatus();
  }

  public async unlock(passphrase: string): Promise<VaultStatus> {
    await this.call('unlock', { passphrase });
    return this.getStatus();
  }

  public async lock(): Promise<VaultStatus> {
    await this.call('lock');
    return this.getStatus();
  }

  public async createWallet(
    label: string,
    algorithm: WalletAlgorithm
  ): Promise<{ account: WalletAccountPublic; oneTimeSeed: string; status: VaultStatus }> {
    const res = await this.call<{
      account: WalletAccountPublic;
      oneTimeSeed: string;
    }>('create', { label, algorithm });
    return {
      account: res.account,
      oneTimeSeed: res.oneTimeSeed,
      status: await this.getStatus(),
    };
  }

  public async importSeed(
    label: string,
    seed: string
  ): Promise<{ account: WalletAccountPublic; status: VaultStatus }> {
    const res = await this.call<{ account: WalletAccountPublic }>('import', { label, seed });
    return {
      account: res.account,
      status: await this.getStatus(),
    };
  }

  public async addWatchOnly(
    label: string,
    address: string,
    isHardwareLedger = false,
    derivationPath?: string
  ): Promise<{ account: WalletAccountPublic; status: VaultStatus }> {
    const res = await this.call<{ account: WalletAccountPublic }>('addWatch', {
      label,
      address,
      isHardwareLedger,
      derivationPath,
    });
    return {
      account: res.account,
      status: await this.getStatus(),
    };
  }

  public async removeAccount(walletId: string): Promise<VaultStatus> {
    await this.call('remove', { walletId });
    return this.getStatus();
  }

  public async getPublicKey(walletId: string): Promise<{ address: string; publicKeyHex: string }> {
    return this.call<{ address: string; publicKeyHex: string }>('getPublicKey', { walletId });
  }

  public async signPayload(
    walletId: string,
    signingPayloadHex: string
  ): Promise<{ address: string; publicKeyHex: string; signatureHex: string }> {
    return this.call<{ address: string; publicKeyHex: string; signatureHex: string }>('signPayload', {
      walletId,
      signingPayloadHex,
    });
  }
}
