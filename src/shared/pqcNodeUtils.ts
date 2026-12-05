// v0.3.2-beta: Post-Quantum Node Readiness Audit, XLS-295 Amendment Radar & Isolated PQC Sandbox Generator

import type { AmendmentVoteRecord, DockerNodeStatus, NodeOpsSnapshot } from './types';

export const RECOMMENDED_XRPLD_IMAGE = 'xrplf/xrpld:3.5.0';

export const ALPHANET_INFO = {
  wsUrl: 'wss://alphanet.nerdnest.xyz',
  rpcUrl: 'https://alphanet.rpc.nerdnest.xyz',
  faucetUrl: 'https://alphanet.faucet.nerdnest.xyz/accounts',
  explorerUrl: 'https://explorer.xrplf.org/wss:alphanet.nerdnest.xyz',
  networkId: 21465,
} as const;

export interface PqcNodeCheckItem {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'info';
  detail: string;
}

export interface PqcNodeReadinessReport {
  score: number;
  grade: 'READY' | 'PREPARING' | 'ACTION_NEEDED';
  checks: PqcNodeCheckItem[];
  xls295Amendments: Array<{ name: string; enabled: boolean; supported: boolean }>;
  recommendedImage: string;
}

export interface PqcSandboxBundle {
  dockerfile: string;
  rippledCfg: string;
  buildCommand: string;
  runCommand: string;
}

function parseSemverTuple(raw?: string): [number, number, number] | null {
  if (!raw) return null;
  const m = String(raw).match(/(\d+)\.(\d+)\.(\d+)/);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function compareTuples(a: [number, number, number], b: [number, number, number]): number {
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] > b[i] ? 1 : -1;
  }
  return 0;
}

/**
 * Audits a self-hosted rippled/xrpld node for Post-Quantum Readiness (XLS-295 ML-DSA-44 / Dilithium)
 * across engine version, amendment status, storage headroom, transport security, and XLS-295 amendment voting.
 */
export function assessNodePqcReadiness(input: {
  nodeSnapshot: NodeOpsSnapshot | null;
  dockerStatus: DockerNodeStatus | null;
  amendments?: AmendmentVoteRecord[];
}): PqcNodeReadinessReport {
  const { nodeSnapshot, dockerStatus, amendments = [] } = input;
  const checks: PqcNodeCheckItem[] = [];
  let score = 0;

  // 1. Official xrplf/xrpld Engine Version & Amendment Block Check
  const verString = nodeSnapshot?.buildVersion ?? dockerStatus?.image ?? '';
  const tuple = parseSemverTuple(verString);
  const blocked = Boolean(nodeSnapshot?.amendmentBlocked);

  if (blocked) {
    checks.push({
      id: 'engine',
      label: 'Engine Version & Mainnet Consensus',
      status: 'warn',
      detail: `Node is amendment_blocked on ${verString || 'older build'}. Pull ${RECOMMENDED_XRPLD_IMAGE} immediately to resume sync.`,
    });
  } else if (tuple && compareTuples(tuple, [3, 5, 0]) >= 0) {
    score += 35;
    checks.push({
      id: 'engine',
      label: 'Engine Version (xrplf/xrpld >= 3.5.0)',
      status: 'pass',
      detail: `Running ${verString} with zero amendment blocks — crypto-agile baseline active for XLS-295 updates.`,
    });
  } else if (tuple && compareTuples(tuple, [3, 4, 1]) >= 0) {
    score += 20;
    checks.push({
      id: 'engine',
      label: 'Engine Version (3.4.x)',
      status: 'warn',
      detail: `Running ${verString}. Upgrade in-place to ${RECOMMENDED_XRPLD_IMAGE} in 1 click for the latest Mainnet protocol updates.`,
    });
  } else {
    checks.push({
      id: 'engine',
      label: 'Engine Version & Image Check',
      status: 'warn',
      detail: verString
        ? `Running ${verString} (below 3.4.1/3.5.0). Upgrade to ${RECOMMENDED_XRPLD_IMAGE} to avoid amendment blocking.`
        : `Poll your node or launch ${RECOMMENDED_XRPLD_IMAGE} in 1-Click Docker Manager to audit live version.`,
    });
  }

  // 2. XLS-295 Storage Headroom (~38-40x larger ML-DSA-44 / Dilithium signatures: ~2,420 bytes vs 64 bytes)
  const freeGb = dockerStatus?.storageInfo?.freeGb ?? null;
  if (freeGb === null) {
    score += 10;
    checks.push({
      id: 'storage',
      label: 'PQC Signature Footprint Headroom',
      status: 'info',
      detail:
        'ML-DSA-44 (XLS-295) signatures are ~2,420 bytes (~40x ECC). Select your node drive to verify >=150 GB free headroom.',
    });
  } else if (freeGb >= 150) {
    score += 30;
    checks.push({
      id: 'storage',
      label: 'PQC Signature Footprint Headroom',
      status: 'pass',
      detail: `${freeGb.toFixed(1)} GB free on node drive (>=150 GB recommended for future ~2.4 KB ML-DSA-44 ledger history).`,
    });
  } else {
    score += 10;
    checks.push({
      id: 'storage',
      label: 'PQC Signature Footprint Headroom',
      status: 'warn',
      detail: `Only ${freeGb.toFixed(1)} GB free. XLS-295 Dilithium payloads grow ~40x larger per tx — keep online_delete=2000 or expand SSD.`,
    });
  }

  // 3. Transport & Harvest-Now-Decrypt-Later Admin Protection
  const rpcUrl = nodeSnapshot?.endpoint ?? '';
  const isLoopback = !rpcUrl || /127\.0\.0\.1|localhost|\[::1\]/i.test(rpcUrl);
  if (isLoopback) {
    score += 20;
    checks.push({
      id: 'transport',
      label: 'Harvest-Now-Decrypt-Later Admin Guard',
      status: 'pass',
      detail:
        'Admin RPC/WS bound strictly to loopback (127.0.0.1) + SSH tunnel recommended for remote VPS (use OpenSSH >=9.9 sntrup761x25519 PQ KEX).',
    });
  } else {
    checks.push({
      id: 'transport',
      label: 'Harvest-Now-Decrypt-Later Admin Guard',
      status: 'warn',
      detail: `Node RPC points to non-loopback endpoint (${rpcUrl}). Use an SSH tunnel (PQ sntrup761x25519/ML-KEM) or TLS 1.3.`,
    });
  }

  // 4. Live XLS-295 / Dilithium / Post-Quantum Amendment Radar
  const pqcRegex = /dilithium|quantum|pqc|xls[-_]?295|ml[-_]?dsa/i;
  const seen = new Map<string, { name: string; enabled: boolean; supported: boolean }>();

  for (const a of nodeSnapshot?.amendments ?? []) {
    if (pqcRegex.test(a.name)) {
      seen.set(a.name, { name: a.name, enabled: a.enabled, supported: a.supported });
    }
  }
  for (const a of amendments) {
    if (pqcRegex.test(a.name) && !seen.has(a.name)) {
      seen.set(a.name, { name: a.name, enabled: a.enabled, supported: a.supported });
    }
  }

  const xls295Amendments = Array.from(seen.values());
  if (xls295Amendments.length > 0) {
    score += 15;
    const names = xls295Amendments.map((a) => `${a.name} (${a.enabled ? 'ENABLED' : 'VOTING'})`).join(', ');
    checks.push({
      id: 'amendment-radar',
      label: 'XLS-295 / Dilithium Amendment Radar',
      status: 'pass',
      detail: `Detected PQC protocol amendment(s): ${names}.`,
    });
  } else {
    score += 15;
    checks.push({
      id: 'amendment-radar',
      label: 'XLS-295 / Dilithium Amendment Radar',
      status: 'info',
      detail:
        'No Mainnet XLS-295 (ML-DSA-44) amendment voting yet — AlphaNet & isolated dilithium-full sandbox are available for testing today.',
    });
  }

  const clampedScore = Math.max(0, Math.min(100, score));
  const grade: PqcNodeReadinessReport['grade'] =
    clampedScore >= 85 ? 'READY' : clampedScore >= 55 ? 'PREPARING' : 'ACTION_NEEDED';

  return {
    score: clampedScore,
    grade,
    checks,
    xls295Amendments,
    recommendedImage: RECOMMENDED_XRPLD_IMAGE,
  };
}

/**
 * Generates an isolated Dockerfile + standalone rippled.cfg tracking upstream XRPLF/rippled
 * `dilithium-full` (XLS-295 ML-DSA-44) on separate loopback ports (5015/6016) so it NEVER conflicts
 * with Mainnet `xrpl-command-node` (5005/6006).
 */
export function generatePqcSandboxBundle(branch = 'dilithium-full'): PqcSandboxBundle {
  const safeBranch = branch.replace(/[^a-zA-Z0-9._/-]/g, '') || 'dilithium-full';

  const dockerfile = `# XRPL Command Center — Isolated XLS-295 Post-Quantum (ML-DSA-44 / Dilithium) Sandbox
# Builds directly from upstream XRPLF/rippled (${safeBranch}) — no custom fork required.
# Runs on isolated ports 127.0.0.1:5015 (Admin RPC) and 127.0.0.1:6016 (WS), never touching Mainnet xrpl-command-node.
FROM ubuntu:24.04 AS builder

ARG XRPLD_REPO=https://github.com/XRPLF/rippled.git
ARG XRPLD_BRANCH=${safeBranch}
ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update && apt-get install -y --no-install-recommends \\
    ca-certificates git curl build-essential cmake ninja-build pkg-config \\
    python3 python3-pip libssl-dev zlib1g-dev \\
  && rm -rf /var/lib/apt/lists/* \\
  && pip3 install --no-cache-dir --break-system-packages conan

WORKDIR /src
RUN git clone --depth 1 --branch "\${XRPLD_BRANCH}" "\${XRPLD_REPO}" .
RUN conan profile detect --force \\
  && conan install . --output-folder=build --build=missing -s build_type=Release \\
  && cmake -S . -B build -G Ninja -DCMAKE_TOOLCHAIN_FILE=build/conan_toolchain.cmake -DCMAKE_BUILD_TYPE=Release \\
  && cmake --build build --target rippled -- -j"$(nproc)"

FROM ubuntu:24.04
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates libssl3 \\
  && rm -rf /var/lib/apt/lists/*
COPY --from=builder /src/build/rippled /usr/local/bin/xrpld-pqc
EXPOSE 5015 6016
ENTRYPOINT ["/usr/local/bin/xrpld-pqc", "--standalone", "-a", "--conf", "/config/rippled.cfg"]
`;

  const rippledCfg = `# XRPL Command Center — Isolated Standalone PQC Sandbox (XLS-295 / Dilithium)
# Strictly loopback-only on ports 5015 (Admin RPC) & 6016 (WS). Safe alongside Mainnet 5005/6006.

[server]
port_rpc_admin_local
port_ws_admin_local

[port_rpc_admin_local]
port = 5015
ip = 0.0.0.0
admin = 127.0.0.1, 172.16.0.0/12, 192.168.0.0/16, 10.0.0.0/8
protocol = http

[port_ws_admin_local]
port = 6016
ip = 0.0.0.0
admin = 127.0.0.1, 172.16.0.0/12, 192.168.0.0/16, 10.0.0.0/8
protocol = ws

[node_size]
small

[node_db]
type=NuDB
path=/var/lib/rippled-pqc/db/nudb
online_delete=2000
advisory_delete=0

[database_path]
/var/lib/rippled-pqc/db

[debug_logfile]
/var/lib/rippled-pqc/log/debug.log

[rpc_startup]
{ "command": "log_level", "severity": "info" }
`;

  return {
    dockerfile,
    rippledCfg,
    buildCommand: 'docker build -t xrpl-pqc-sandbox:dilithium .',
    runCommand:
      'docker run -d --name xrpl-pqc-sandbox -p 127.0.0.1:5015:5015 -p 127.0.0.1:6016:6016 -v "$(pwd)":/config xrpl-pqc-sandbox:dilithium',
  };
}
