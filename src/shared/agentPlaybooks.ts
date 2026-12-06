// v0.4.0-beta: Curated Read-First Guarded AI Co-Pilot Playbooks
import { MCP_TOOLS_CATALOG, sanitizeAuditSummary } from './mcpAgentUtils';

export interface AgentPlaybook {
  id: string;
  title: string;
  badge: string;
  description: string;
  requiredTools: readonly string[];
  readOnly: true;
  promptTemplate: string;
}

export interface PlaybookPromptContext {
  network?: string;
  activeAddress?: string;
}

export const AGENT_PLAYBOOKS: readonly AgentPlaybook[] = [
  {
    id: 'audit-wallet-pq-trustlines',
    title: 'Audit Wallet Post-Quantum & Trustline Risk',
    badge: 'PQC & Risk',
    description:
      'Inspect unlocked wallet balances, trustlines, and secp256k1 / XLS-295 Post-Quantum exposure without modifying state.',
    requiredTools: ['xrpl_get_wallet_portfolio', 'xrpl_rpc_query'],
    readOnly: true,
    promptTemplate:
      'Audit my portfolio for Post-Quantum (XLS-295 / secp256k1 key-exposure) and trustline counterparty risk using read-only tools only. Check my wallets, XRP reserves, and active trustlines, then rank any remediation steps. Strictly read-only: require explicit human confirmation before drafting any transaction.',
  },
  {
    id: 'diagnose-docker-xrpld-node',
    title: 'Diagnose Local Docker xrpld Node & Peers',
    badge: 'Node Ops',
    description:
      'Inspect local Docker xrpld sync state, peer connectivity, validated ledger range, disk storage, and recent logs.',
    requiredTools: ['xrpl_get_node_health', 'xrpl_get_network_status'],
    readOnly: true,
    promptTemplate:
      'Run a read-only node health diagnostic on my local Docker xrpld node and peers. Report sync state, peer count, validated ledger range, storage headroom, and any warnings in recent logs. Strictly read-only: do not alter container state without explicit human confirmation.',
  },
  {
    id: 'scan-top-amm-pools',
    title: 'Scan Top AMM Pools (Yield vs. IL Risk)',
    badge: 'DeFi / AMM',
    description:
      'Evaluate live XRPL XLS-30 AMM pool liquidity, trading fees, market volatility, and impermanent-loss risk.',
    requiredTools: ['xrpl_get_token_market', 'xrpl_rpc_query', 'xrpl_get_network_status'],
    readOnly: true,
    promptTemplate:
      'Scan top XRPL AMM pools and XRP/USD market technicals to compare trading-fee yield versus impermanent-loss (IL) risk using read-only market and amm_info queries. Summarize liquidity depth, volatility, and key risks. Strictly read-only: require explicit human confirmation before any LP deposit or write action.',
  },
  {
    id: 'alphanet-l1-smart-contract-quickstart',
    title: 'AlphaNet L1 Smart Contract Quickstart (ID 21465)',
    badge: 'AlphaNet 21465',
    description:
      'Check active network status, AlphaNet (Network ID 21465) readiness, and read-only L1 smart contract / amendment prerequisites.',
    requiredTools: ['xrpl_get_network_status', 'xrpl_rpc_query'],
    readOnly: true,
    promptTemplate:
      'Check live network status and prepare a read-only AlphaNet L1 Smart Contract Quickstart (Network ID 21465, wss://alphanet.nerdnest.xyz). Inspect server_info and enabled amendments, list safe test-faucet and contract inspection steps, and require explicit human confirmation before any network switch or transaction signing.',
  },
] as const;

export function getPlaybookById(id: string): AgentPlaybook | undefined {
  return AGENT_PLAYBOOKS.find((pb) => pb.id === id);
}

export function validatePlaybookGuardrails(playbook: AgentPlaybook): {
  valid: boolean;
  issues: string[];
} {
  const issues: string[] = [];

  if (playbook.readOnly !== true) {
    issues.push('Playbook must be strictly readOnly: true.');
  }
  if (!playbook.id.trim()) {
    issues.push('Playbook id must be non-empty.');
  }
  if (!playbook.title.trim()) {
    issues.push('Playbook title must be non-empty.');
  }
  if (!playbook.promptTemplate.trim()) {
    issues.push('Playbook promptTemplate must be non-empty.');
  }
  if (!playbook.requiredTools || playbook.requiredTools.length === 0) {
    issues.push('Playbook must declare at least one required read-only MCP tool.');
  }

  for (const toolName of playbook.requiredTools ?? []) {
    const spec = MCP_TOOLS_CATALOG.find((t) => t.name === toolName);
    if (!spec) {
      issues.push(`Unknown MCP tool in requiredTools: ${toolName}`);
    } else if (spec.tier !== 'read') {
      issues.push(`Non-read-only tool "${toolName}" (tier: ${spec.tier}) is forbidden in guarded read-first playbooks.`);
    }
  }

  return { valid: issues.length === 0, issues };
}

export function renderPlaybookPrompt(
  playbook: AgentPlaybook,
  context?: PlaybookPromptContext
): string {
  const parts: string[] = [playbook.promptTemplate.trim()];
  const contextBits: string[] = [];

  if (context?.network && context.network.trim()) {
    contextBits.push(`Active network: ${sanitizeAuditSummary(context.network.trim(), 48)}`);
  }
  if (context?.activeAddress && /^r[1-9A-HJ-NP-Za-km-z]{24,34}$/.test(context.activeAddress.trim())) {
    contextBits.push(`Focused address: ${context.activeAddress.trim()}`);
  }

  if (contextBits.length > 0) {
    parts.push(`[Read-Only Context: ${contextBits.join(' • ')}]`);
  }

  return parts.join(' ');
}
