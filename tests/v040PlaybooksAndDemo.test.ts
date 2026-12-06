import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  AGENT_PLAYBOOKS,
  getPlaybookById,
  renderPlaybookPrompt,
  validatePlaybookGuardrails,
  type AgentPlaybook,
} from '../src/shared/agentPlaybooks';
import {
  MCP_TOOLS_CATALOG,
  parseNaturalLanguageAgentIntent,
} from '../src/shared/mcpAgentUtils';
// @ts-expect-error ESM script module without .d.ts declaration
import { buildWebDemo, rewriteHtmlForStaticDemo } from '../scripts/build-web-demo.mjs';

const REPO_ROOT = path.resolve(__dirname, '..');

describe('v0.4.0-beta Guarded AI Co-Pilot Playbooks', () => {
  it('defines the 4 curated read-first playbooks with exact required titles', () => {
    expect(AGENT_PLAYBOOKS).toHaveLength(4);
    expect(AGENT_PLAYBOOKS.map((p) => p.title)).toEqual([
      'Audit Wallet Post-Quantum & Trustline Risk',
      'Diagnose Local Docker xrpld Node & Peers',
      'Scan Top AMM Pools (Yield vs. IL Risk)',
      'AlphaNet L1 Smart Contract Quickstart (ID 21465)',
    ]);

    const ids = new Set(AGENT_PLAYBOOKS.map((p) => p.id));
    expect(ids.size).toBe(4);
  });

  it('enforces readOnly: true and strictly read-tier MCP tools on every playbook', () => {
    for (const pb of AGENT_PLAYBOOKS) {
      expect(pb.readOnly).toBe(true);
      expect(pb.badge.trim().length).toBeGreaterThan(0);
      expect(pb.description.trim().length).toBeGreaterThan(10);
      expect(pb.requiredTools.length).toBeGreaterThan(0);
      expect(pb.promptTemplate.toLowerCase()).toContain('human confirmation');

      const check = validatePlaybookGuardrails(pb);
      expect(check.valid, `${pb.id}: ${check.issues.join('; ')}`).toBe(true);
      expect(check.issues).toEqual([]);
    }
  });

  it('rejects non-read-only or write/automation tools in validatePlaybookGuardrails', () => {
    const tampered = {
      ...AGENT_PLAYBOOKS[0],
      requiredTools: ['xrpl_draft_transaction', 'cc_node_docker_action', 'nonexistent_tool'],
    } as unknown as AgentPlaybook;

    const result = validatePlaybookGuardrails(tampered);
    expect(result.valid).toBe(false);
    expect(result.issues.length).toBeGreaterThanOrEqual(3);
  });

  it('looks up playbooks by id and renders prompts with optional safe read-only context', () => {
    const pb = getPlaybookById('alphanet-l1-smart-contract-quickstart');
    expect(pb).toBeDefined();
    expect(pb?.title).toBe('AlphaNet L1 Smart Contract Quickstart (ID 21465)');
    expect(getPlaybookById('does-not-exist')).toBeUndefined();

    const plain = renderPlaybookPrompt(pb!);
    expect(plain).toBe(pb!.promptTemplate);

    const withCtx = renderPlaybookPrompt(pb!, {
      network: 'alphanet',
      activeAddress: 'rPT1Sjq2YGrBMTttX4GZHjKu9dyfzbpAYe',
    });
    expect(withCtx).toContain('Active network: alphanet');
    expect(withCtx).toContain('Focused address: rPT1Sjq2YGrBMTttX4GZHjKu9dyfzbpAYe');

    // Ignores non-classic address / potential seed strings
    const withInvalidAddr = renderPlaybookPrompt(pb!, {
      activeAddress: 'sEd7NotARealSeed123456789012345',
    });
    expect(withInvalidAddr).not.toContain('sEd7NotARealSeed');
  });

  it('routes every playbook prompt strictly to read-tier tools in the built-in local copilot', () => {
    for (const pb of AGENT_PLAYBOOKS) {
      const plans = parseNaturalLanguageAgentIntent(renderPlaybookPrompt(pb));
      expect(plans.length, `Expected local copilot tool plan for ${pb.id}`).toBeGreaterThan(0);

      for (const plan of plans) {
        const spec = MCP_TOOLS_CATALOG.find((t) => t.name === plan.toolName);
        expect(spec, `Unknown tool ${plan.toolName}`).toBeDefined();
        expect(spec?.tier, `Playbook ${pb.id} triggered non-read tool ${plan.toolName}`).toBe('read');
      }
    }
  });
});

describe('v0.4.0-beta Zero-Install Web Demo Builder & Landing Page', () => {
  it('rewrites root-relative Vite asset paths to relative ./ paths for GitHub Pages subpaths', () => {
    const raw = `<!doctype html><html><head><script type="module" src="/assets/index-abc.js"></script><link rel="stylesheet" href="/assets/index-abc.css"></head><body><div id="root"></div></body></html>`;
    const rewritten = rewriteHtmlForStaticDemo(raw);

    expect(rewritten).toContain('src="./assets/index-abc.js"');
    expect(rewritten).toContain('href="./assets/index-abc.css"');
    expect(rewritten).not.toContain('"/assets/');
    expect(rewritten).toContain('name="xrpl-web-demo"');
  });

  it('copies a Vite dist/ bundle into docs/demo/ cleanly and safely', () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'xrpl-web-demo-test-'));
    try {
      const distDir = path.join(tmpRoot, 'dist');
      const outDir = path.join(tmpRoot, 'docs', 'demo');
      fs.mkdirSync(path.join(distDir, 'assets'), { recursive: true });
      fs.writeFileSync(
        path.join(distDir, 'index.html'),
        '<!doctype html><html><head><script src="/assets/app.js"></script></head><body>ok</body></html>',
        'utf8'
      );
      fs.writeFileSync(path.join(distDir, 'assets', 'app.js'), 'console.log("xrpl");', 'utf8');

      const res = buildWebDemo({ distDir, outDir, autoBuild: false });
      expect(res.filesCopied).toBe(2);
      expect(fs.existsSync(path.join(outDir, 'assets', 'app.js'))).toBe(true);

      const outHtml = fs.readFileSync(path.join(outDir, 'index.html'), 'utf8');
      expect(outHtml).toContain('src="./assets/app.js"');
      expect(outHtml).toContain('xrpl-web-demo');
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('throws a descriptive error when dist/index.html is missing and autoBuild is false', () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'xrpl-web-demo-missing-'));
    try {
      expect(() =>
        buildWebDemo({
          distDir: path.join(tmpRoot, 'missing-dist'),
          outDir: path.join(tmpRoot, 'demo'),
          autoBuild: false,
        })
      ).toThrow(/Missing Vite bundle/i);
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('includes a prominent Launch Live Web Demo CTA pointing to demo/index.html in docs/index.html', () => {
    const html = fs.readFileSync(path.join(REPO_ROOT, 'docs', 'index.html'), 'utf8');
    expect(html).toContain('href="demo/index.html"');
    expect(html).toContain('Launch Live Web Demo');
    expect(html).toContain('v0.4.0-beta');
  });
});

describe('v0.4.0-beta CI macOS/Windows/Linux Reliability Hardening', () => {
  it('enforces fail-fast: false, timeout-minutes: 45, and preserves artifact & release steps', () => {
    const yml = fs.readFileSync(
      path.join(REPO_ROOT, '.github', 'workflows', 'build.yml'),
      'utf8'
    );
    expect(yml).toContain('fail-fast: false');
    expect(yml).toContain('timeout-minutes: 45');
    expect(yml).toContain('CSC_IDENTITY_AUTO_DISCOVERY: false');
    expect(yml).toContain('actions/upload-artifact@v4');
    expect(yml).toContain('softprops/action-gh-release@v2');
    expect(yml).toContain('macos-latest');
    expect(yml).toContain('windows-latest');
    expect(yml).toContain('ubuntu-latest');
  });
});
