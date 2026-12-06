<p align="center">
  <img src="docs/banner.svg" alt="XRPL Command Center — Real-Time XRP Ledger Telemetry, Rust Vault, Pro DEX, Docker Node & MCP Hub" width="100%" />
</p>

<p align="center">
  <a href="https://github.com/petebiggam357/xrpl-command-center/releases"><img src="https://img.shields.io/badge/version-v0.4.0--beta-38bdf8?style=for-the-badge" alt="Version" /></a>
  <a href="https://petebiggam357.github.io/xrpl-command-center/demo/"><img src="https://img.shields.io/badge/live%20demo-Web%20Preview-0ea5e9?style=for-the-badge" alt="Live Web Demo" /></a>
  <a href="#cross-platform-packaging"><img src="https://img.shields.io/badge/platforms-Linux%20%E2%80%A2%20Windows%20%E2%80%A2%20macOS-34d399?style=for-the-badge" alt="Platforms" /></a>
  <a href="#security--vault-architecture"><img src="https://img.shields.io/badge/security-Rust%20Argon2id%20%E2%80%A2%20PQC%20%E2%80%A2%20MCP-a78bfa?style=for-the-badge" alt="Security" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-64748b?style=for-the-badge" alt="License" /></a>
</p>

<p align="center">
  <strong>Command the live XRP Ledger in real time — zero custody, local-first, and agent-ready.</strong><br/>
  Desktop App (<code>.AppImage</code>, <code>.exe</code>, <code>.dmg</code>) • 3D Consensus Globe • Pro DEX Charts &amp; AMM • Rust Argon2id Vault • 1-Click Docker <code>xrpld</code> • Built-In MCP Server
</p>

---

## Overview

**XRPL Command Center** is a cross-platform desktop application (Linux `.AppImage`, Windows `.exe`, macOS `.dmg`) engineered to make the live **XRP Ledger** visually tangible and agent-ready in real time—combining an embedded loopback-only **Agent & MCP Hub** (14 tiered MCP tools + slide-over Copilot drawer), a 60fps consensus & transaction visualization engine, a lit **3D Holographic Validator Globe** with Fresnel atmosphere & traveling consensus arcs, **Full-Ledger Token Discovery** (`100,000+` XRPLMeta search + live stream token capture + direct on-ledger RPC discovery), a guided 5-step **Token Launcher & Wizard** (IOU + AMM & XLS-33 MPT), an **XLS-20 NFT Studio & Collection Launchpad**, an amendment-aware **XLS-65 Single Asset Vault & XLS-66 Lending Studio**, an encrypted Rust Argon2id multi-wallet vault with **strict Locked Privacy Shield & configurable Auto-Lock Timeout**, a Pro DEX pathfinding & AMM IL simulator, institutional `MPT`/`Oracle`/`DID` tools, a 1-click Docker `rippled` node manager with `rippled.cfg` diff studio, and embedded SQLite analytics with CoinTracker/Koinly tax CSV export.

<div align="center">

![XRPL Command Center Animated Feature Tour](docs/media/xrpl-command-center-tour.gif)

*Full 1080p Launch Promo Video: [`docs/media/xrpl-command-center-promo.mp4`](docs/media/xrpl-command-center-promo.mp4)*

</div>

### Visual Screenshot Tour

| Command Deck (Consensus, Particle River & Mempool) | Wallets & Pro DeFi Studio (Rust Argon2id Vault) |
| :---: | :---: |
| ![Command Deck](docs/media/screenshots/01-command-deck.png) | ![Wallets & DeFi](docs/media/screenshots/02-wallets-defi.png) |

| 3D Holographic Continent Consensus Globe | Tokens, DEX Spread Radar & XLS-30 AMM IL Simulator |
| :---: | :---: |
| ![3D Continent Globe](docs/media/screenshots/03-3d-globe.png) | ![Tokens & AMM](docs/media/screenshots/04-tokens-dex-amm.png) |

| XLS-20 NFT Studio & Collection Launchpad | XLS-65 Vaults & XLS-66 First-Loss Waterfall |
| :---: | :---: |
| ![NFT Studio](docs/media/screenshots/05-nft-studio.png) | ![Vaults & Lending](docs/media/screenshots/06-vaults-lending.png) |

| My Node Ops, Node Health Doctor & 1-Click Docker | XRPL Academy — 6 Interactive 60fps Animations |
| :---: | :---: |
| ![Node Ops](docs/media/screenshots/07-node-ops.png) | ![XRPL Academy Animations](docs/media/screenshots/08-xrpl-academy-animations.png) |

---

## Core Modules

| Module | What You See & Control |
| :--- | :--- |
| **Agent & MCP Hub (`Ctrl+J` Top Bar Drawer)** | Slide-over command drawer accessible from any screen without cluttering the 13-tab sidebar. Includes an embedded **Loopback-Only MCP JSON-RPC 2.0 Server (`127.0.0.1:18490/mcp`)** secured by a rotatable 256-bit Bearer token with 1-click Claude Desktop / Cursor / Antigravity JSON config & `curl` test, **14 Zero-Trust Tiered Tools** (**Tier 1** Read-Only Telemetry/RPC, **Tier 2** Cockpit UI & Docker Node Automation, **Tier 3** Human-in-the-Loop Tx Drafting that ONLY opens the Signing Modal and NEVER signs autonomously), **4 1-Click Guarded Read-First AI Playbooks** (PQ/Trustline Audit, Docker Node Diagnostics, AMM Yield vs. IL Scan, AlphaNet L1 Quickstart), an **In-App XRPL Agent Copilot** supporting a **Built-in Local Copilot (Zero API Key)** plus BYO **Ollama / OpenAI / Anthropic Claude / Google Gemini** (OS-keyring-encrypted API key), and a live seed-redacted **Tool Audit Log**. |
| **Command Deck** | 60fps delta-time HTML5 Canvas **Live Consensus Core** (`OPEN → ESTABLISH → 80% QUORUM → VALIDATED`), 6-lane **Transaction Particle River**, **Live Mempool & Open-Ledger Fee-Pressure Radar** (real-time pre-consensus pending queue, escalation meter & pending whales), **Whale Radar** (with optional WebAudio synth chime), scrolling **Validated Ledger Chain**, **Live Fee Escalation Meter** & **5-Min Trending Tokens**, live **XRP/USD HUD Ticker**, toggleable **Live FPS / Latency / Heap Perf HUD**, **Saved Custom Node Endpoint Profiles**, and click-to-inspect live transaction tape with **Interactive Account Fund-Flow Graph** in the Inspector Drawer. |
| **3D Holographic Globe** | Lazy-loaded interactive **Three.js WebGL2** validator & peer topology globe featuring lit bathymetric ocean specular shading, topographic continent relief & glowing city/hub light clusters, a custom **GLSL Fresnel Atmosphere Shader**, deep-space starfield & tilted orbital telemetry rings, **3D UNL Validator Beacons**, **traveling photon packets** along geodesic consensus arcs, a **3D Ledger-Close Quorum Shockwave Ring**, live **hover tooltips**, **All / UNL / Validators / Peers** layer filters, smooth zoom/reset controls, **Click-to-Focus Validator Hub Chips**, and click-to-inspect right-side **Node Details drawer**. |
| **Validator Constellation** | Live XRPLF Validator History Service (`data.xrplf.org`) metrics, UNL filters, 1h / 24h / 30d agreement scores, `rippled` version breakdown, live `validationReceived` vote pulses, and **XRPL Amendment Voting Radar** (80% activation progress). |
| **Tokens, DEX & AMM Explorer** | **Full-Ledger Token Discovery**: searches the entire `100,000+` XRPLMeta registry by currency symbol (e.g., `RIP`, `RLUSD`), name, issuer `r...` address, or `CURRENCY:rISSUER` with automatic **direct on-ledger RPC fallback** (`gateway_balances` + `account_info`) for newly created or Testnet/Devnet tokens, a dedicated **Live on Stream** real-time token discovery tab capturing multi-token `OfferCreate`/`Payment`/`TrustSet`/`AMM*` stream assets with canonical 40-hex currency encoding & live tx counters, **Pinned / Custom Token** persistence (`+ Add / Pin Custom Token`), and `+200` XRPLMeta pagination. Includes **Pro Interactive OHLCV Trading Charts & Technical Indicators** (`XRP/USD` + `<TOKEN>/XRP`; Candlesticks, Heikin-Ashi, Area, EMA/SMA/Bollinger/VWAP/RSI/MACD) with **Open Limit Order Price Overlays**, **Click-to-Price Quick Limit Order Bar**, and **Combined CLOB + XLS-30 AMM Slippage Guard (bps & split preview)**, **Issuer Risk Flags**, **Live CLOB vs. AMM Spread Radar**, **XLS-30 AMM IL & Yield Simulator**, **60fps Depth Wall + `x·y=k` Curve**, and **XRP/USD Price Target Alerts**. |
| **Token Launcher & Batch Airdrop** | Guided 5-step **XRPL Token Launcher** supporting **Classic XRPL IOUs** (Issuer + Distributor two-wallet architecture) and **XLS-33 Multi-Purpose Tokens (`MPT`)**, 1-click presets (`Community / Meme`, `Regulated RWA`, `Institutional MPT`), live 3-char / 160-bit 40-hex currency validation, `TransferRate` & `TickSize` encoding, governance flags (`DefaultRipple`, `Clawback`, `RequireAuth`, `NoFreeze`), optional **XLS-30 AMM Liquidity Pool** seeding, live **`xrp-ledger.toml`** generation & linting, and **CSV Batch Airdrop Studio** with downloadable receipt CSV. |
| **XLS-20 NFT Studio & Launchpad** | End-to-end **1-of-1 & Collection NFT Launchpad** with an **XLS-24d Metadata Builder & Preflight Linter** (enforces XRPL's 256-byte URI limit, IPFS immutability, `tfTransferable`/`tfBurnable`/`tfOnlyXRP` flags & royalties), **Live Marketplace Card Preview**, **Collection Batch Minter** (sequential IPFS CIDs or CSV + Traits) with exact **XLS-20 `NFTokenPage` Reserve & Cost Calculator**, **Trait Rarity & Distribution Analyzer**, **Post-Mint Bulk Sell-Offer & 0-XRP Whitelist Airdrop Queue**, and an interactive **Creator Playbook ("What Sells Best on XRPL")**. |
| **XLS-65 Vaults & XLS-66 Lending** | Amendment-aware **Single Asset Vault (`XLS-65`) & Native Lending Protocol (`XLS-66`) Studio** with live validator activation status badges, native `VaultCreate` (Public or XLS-80 Permissioned Domain), `VaultDeposit`, `VaultWithdraw`, `LoanBrokerSet`, and `LoanPay` transaction builders, live on-ledger `vault_info` / `ledger_entry` inspectors, and an interactive **Yield & First-Loss Cover Waterfall Simulator**. |
| **Wallets & Pro DeFi Studio** | Process-isolated **Rust Argon2id + AES-256-GCM (128-bit PQ-Safe) + Zeroize Vault** with **Strict Vault Lock Privacy Shield** (hides all wallet addresses, balances, net worth, trustlines, NFTs & transaction history below the passphrase bar and wipes cached portfolio state while locked, synced live with main-process auto-lock) and an inline persisted **Auto-Lock Timeout** control (`1m / 5m / 15m / 30m / 60m / 2h / Never` + live countdown). Includes **Live Post-Quantum Public-Key Exposure Scanner**, **SHA-512 Integrity-Sealed `.xrplvault` Backup/Restore**, **Offline Printable Cold Recovery Sheet**, **1-Click Account Security & Reserve Audit (.md)**, **Multi-Wallet Portfolio Groups**, **Dry-Run Tx Simulator**, **Open-SDK Hardware & Cold Wallet Hub** (**Ledger WebHID USB**, **Trezor**, **Keystone 3 Pro**, **Tangem**, **D'CENT / Ellipal**, **Xaman**), **Smart Address Book & Destination-Tag Guard**, **X-Address decode**, **Escrow Vesting**, **Payment Channels**, **RegularKey Rotation**, **Multi-Sign**, **Smart Pathfinding Swap**, DEX/AMM tools, and **1-Click Testnet Playground**. |
| **Institutional Studio** | Issue **Multi-Purpose Tokens (`MPTokenIssuanceCreate`, `MPTokenAuthorize`)**, manage regulated **`Clawback` (`XLS-39`)**, generate & lint **`xrp-ledger.toml`** with 1-click `AccountSet` domain linking, query & publish **XLS-47 Price Oracles (`get_aggregate_price` / `OracleSet`)**, and resolve/anchor **XLS-40 W3C DIDs (`DIDSet`)**. |
| **RPC Console, Time Machine & AlphaNet Contracts** | Interactive **XRPL JSON-RPC / WebSocket Playground** with 8 one-click `rippled` presets (`server_info`, `fee`, `account_info`, `account_objects`, `amm_info`, `book_offers`, `gateway_balances`, `ledger_entry`), live JSON validation, latency readout & saved query history, a **Ledger Time Machine** to jump to or step across any historical validated ledger (`-1000` to `+10` / `Latest`), and an **XRPL AlphaNet L1 Smart Contract Studio (`XLS-101 WASM`, Network ID `21465`)** with starter WASM templates (`Counter`, `Escrow Guard`, `Token Vault`), `ContractCreate`/`ContractCall` payload builders, fee/CU estimator, and 1-click AlphaNet connect & faucet. |
| **My Node Ops & Docker** | **1-Click Cross-Platform Docker `xrpld` Launcher** (`xrplf/xrpld:3.5.0` Mainnet/Testnet/Devnet/**AlphaNet ID `21465`**/**Isolated PQC Sandbox `5015`/`6016`**, loopback-only host admin `127.0.0.1:5005`) + **Dual-Container Node Dashboard** (`xrpl-command-node` on `5005/6006` alongside independent `xrpl-pqc-sandbox` on `5015/6016` with dedicated Start/Stop/Restart/Remove & Logs controls) + **1-Click In-Place Image Upgrade (`Pull & Upgrade Image` with live Docker Hub `xrplf/xrpld` tag fetcher, zero config/DB loss)**, **Post-Quantum Node Readiness Audit & Rust ML-DSA-44 (`XLS-295`) Key Lab** (`ed25519-dalek` vs. FIPS 204 ML-DSA-44 size & benchmark lab), **Automatic Node Health Doctor & 5-Stage Sync Tracker** (`disconnected → connected → syncing → tracking → full` with NTP/peer/I/O diagnostics), **Custom Storage Drive & Folder Picker** (store multi-GB/TB `NuDB`/`RocksDB` ledger history on any internal NVMe or external SSD with live free-space monitoring), **Visual `rippled.cfg` & `validators.txt` Diff Studio** with timestamped `.bak` auto-backups, SSH-tunneled admin telemetry, and **Auto-Detecting Local/Docker Log Tailer**. |
| **Analytics, Themes & Diagnostics** | **Unified Portfolio P&L Equity Curve (24H/7D/30D SVG + Asset Allocation)** & **Real-Time Alerts/Watchlist** (whale thresholds, amendment `>=80%` radar, local node peer drop, DEX order fills, watched `r...` addresses & OS notifications), embedded **WebAssembly SQLite (`command-center.sqlite`)** recording ledger throughput & tracked wallet transaction journals, **1-click CoinTracker/Koinly Tax CSV** & raw CSV export, **4 HUD Themes** (`Cyber Cyan`, `Emerald Matrix`, `Solar Amber`, `Midnight High-Contrast`), **Custom Vault Auto-Lock (`1m/5m/15m/30m/60m/2h/Never`)**, **Redacted Diagnostics Export** (auto-strips XRPL seeds), **OS System Tray Mode**, **30s Background Node Watchdog**, and **Seamless In-Place App Updater** (`Check → Download with Live Progress & SHA-256 Verification → Restart & Install` with atomic Linux `.AppImage` swap, `.prev.bak` rollback, local `.AppImage` swapper, and 100% preserved `userData` wallets/settings/node config). |
| **XRPL Academy (Education)** | Built-in interactive XRP Ledger & Command Center education hub with **12 deep lessons** (including Post-Quantum Cryptography on XRPL, XLS-65 Single Asset Vaults & XLS-66 Native Lending Protocol, Consensus/UNL, Reserves, Destination Tags/X-Addresses, TrustLines, CLOB + XLS-30 AMM, Escrows/Checks/NFTs, Rust Vault & Hardware Custody, Institutional MPT/Oracles/DIDs, Self-Hosted Nodes & Command Center Tour), **6 Interactive 60fps Visual Protocol Animations**, **mastery progress tracking**, **Interactive Reserve & Fee Simulator**, **20-term searchable XRPL Glossary**, and **12 curated official XRPL docs & explorer links**. |

---

## System Architecture

```mermaid
flowchart LR
  subgraph EXT["XRPL Network, External MCP Clients, Docker & Hardware"]
    PUB["XRPL WS Clusters (Mainnet / Testnet / Devnet)"]
    VHS["XRPLF VHS, XRPL Meta (100k+ Search), XRPScan & Spot APIs"]
    MCPCLI["External MCP Agents (Claude Desktop / Cursor / Antigravity)"]
    DOCKER["Local Docker Engine (xrpld Container)"]
    DRIVE["Custom Storage Drive (Internal NVMe / External SSD)"]
    HW["Ledger WebHID, Trezor Bridge/WebUSB, Keystone/Tangem/Xaman Cold QR"]
  end

  subgraph RUST["Process-Isolated Rust Sidecar (Zero Network)"]
    RV["xrpl-vault-sidecar (Argon2id + AES-256-GCM + Zeroize)"]
  end

  subgraph MAIN["Electron Main Process (Isolated Security Boundary)"]
    STREAM["Resilient WS Failover Pool + 25s Stall Watchdog"]
    MCP["Loopback MCP Server (127.0.0.1:18490) + AI Copilot Runtime"]
    VAULT["Vault Orchestrator + Lock Privacy + Persisted Timeout"]
    DOCKSVC["DockerNodeService + Drive Picker + Config Diff"]
    SQL["SQLite Analytics (sql.js) + CSV Export"]
    TRAY["System Tray Watchdog + AutoUpdater"]
  end

  subgraph UI["Renderer Cockpit (React + TS + 60fps Canvas2D + Three.js)"]
    DECK["Command Deck + 3D Fresnel Globe + Validators + Full Token Search"]
    AGENT["Top-Bar Slide-Over Agent & MCP Hub Drawer (Ctrl+J)"]
    WALLET["Token Launcher + Locked-Shield Wallets, PathSwap, AMM & NFTs"]
    PRIM["Institutional (MPT, Oracles, DID, TOML)"]
    NODE["My Node Ops + Docker + Analytics"]
  end

  PUB --> STREAM
  VHS --> STREAM
  MCPCLI -- "Bearer Auth (127.0.0.1)" --> MCP
  MCP <--> STREAM
  MCP <--> VAULT
  MCP <--> DOCKSVC
  MCP <--> AGENT
  DOCKER --> DOCKSVC
  DRIVE --> DOCKSVC
  HW --> WALLET
  RV <--> VAULT
  STREAM --> SQL
  STREAM --> TRAY
  VAULT --> STREAM
  STREAM --> DECK
  STREAM --> WALLET
  STREAM --> PRIM
  DOCKSVC --> NODE
  SQL --> NODE
```

---

## Quick Start

### Option 1: Launch a Packaged Release (`v0.4.0-beta`)

Download the package for your operating system from the **Releases** page:

- **Linux (`.AppImage`):**
  ```bash
  chmod +x XRPL-Command-Center-0.4.0-beta-linux-x86_64.AppImage
  ./XRPL-Command-Center-0.4.0-beta-linux-x86_64.AppImage
  ```
  > **Ubuntu / Debian tip:** If AppArmor user-namespace restrictions or missing FUSE2 prevent direct launch, run with `--appimage-extract-and-run --no-sandbox`. On first AppImage launch, the desktop dock icon is automatically registered in `~/.local/share/icons` and `~/.local/share/applications`.
- **Windows (`.exe`):** Run `XRPL-Command-Center-0.4.0-beta-win-x64-setup.exe` (installer) or `XRPL-Command-Center-0.4.0-beta-win-x64-portable.exe` (standalone portable binary).
- **macOS (`.dmg`):** Open `XRPL-Command-Center-0.4.0-beta-mac-arm64.dmg` (Apple Silicon) and drag **XRPL Command Center** to Applications.

#### Verify Release Checksums (SHA-256)

Every release attaches per-platform SHA-256 manifests (`SHA256SUMS-linux.txt`, `SHA256SUMS-win.txt`, `SHA256SUMS-mac.txt`) so you can cryptographically verify your download before running:

```bash
# Linux (Ubuntu / Debian)
sha256sum -c SHA256SUMS-linux.txt

# macOS
shasum -a 256 -c SHA256SUMS-mac.txt

# Windows (PowerShell)
Get-FileHash .\XRPL-Command-Center-0.4.0-beta-win-x64-setup.exe -Algorithm SHA256
```

### Option 2: Run From Source (Development)

**Prerequisites:** Node.js `>=18.19` (Node 20 LTS recommended), `npm`, and Rust (`cargo` / `rustc`) for compiling the native vault sidecar.

```bash
npm install
npm run build:rust
npm run dev
```

### Verification & Tests

```bash
cargo test --manifest-path rust-vault/Cargo.toml  # Rust Argon2id + ed25519/secp256k1 unit tests
npm run typecheck                                 # Strict TS checks for renderer & Electron
npm test                                          # 176 Vitest tests across 27 suites
npm run build                                     # Vite + esbuild + staged Rust sidecar
```

---

## Managing Your Own `rippled` / Clio Node

Open **My Node Ops** in the left navigation rail:

1. **Choose a Storage Drive / Folder:** In **1-Click Docker Node**, click **Browse Drive / Folder…** to pick any fast internal NVMe, secondary hard drive, or external SSD for your `NuDB` / `RocksDB` ledger database. Free disk space is checked live (`fs.statfs`) with low-space warnings (`< 30 GB`).
2. **1-Click Local Docker Node:** Pick Network (`Mainnet` / `Testnet` / `Devnet`), Hardware Sizing (`16 GB` / `32 GB` / `64 GB+`), and Backend (`NuDB` / `RocksDB`), then click **Provision & Launch**. Admin RPC (`127.0.0.1:5005`) and WS (`127.0.0.1:6006`) are bound strictly to loopback.
3. **Visual `rippled.cfg` Diff Studio:** Edit `rippled.cfg` and `validators.txt` with live red/green unified line diffs and automatic timestamped `.bak` backups before saving.
4. **Remote VPS (Secure SSH Tunnel):**
   ```bash
   ssh -N -L 5005:127.0.0.1:5005 -L 6006:127.0.0.1:6006 user@your-xrpl-node
   ```
   Leave the app pointed at `http://127.0.0.1:5005`, click **Poll Node**, or enable the **30s Background Node Watchdog** under **Analytics & Tray**.

---

## Cross-Platform Packaging

```bash
npm run dist:linux   # -> release/XRPL-Command-Center-0.4.0-beta-linux-x86_64.AppImage
npm run dist:win     # -> release/XRPL-Command-Center-0.4.0-beta-win-x64-{setup,portable}.exe
npm run dist:mac     # -> release/XRPL-Command-Center-0.4.0-beta-mac-arm64.dmg
```

---

## Keyboard Shortcuts & Performance

| Control | Action |
| :--- | :--- |
| `Ctrl+J` / `Cmd+J` | Toggle **Agent & MCP Command Hub** slide-over drawer (Copilot Chat, Local MCP Server & Audit Log) |
| `Ctrl+K` / `Cmd+K` | Open Universal Command Palette (inspect address, tx hash, ledger, or switch modules) |
| `Ctrl+B` / `Cmd+B` | Toggle Full-Bleed Widescreen Focus Mode (collapse/expand left navigation rail) |
| `Alt+1` … `Alt+9` | Instant keyboard jump between primary modules (Command, Wallets, Globe, Validators, Tokens, Launcher, NFT Studio, Vaults, Node Ops) |
| `Esc` | Close Command Palette, Signing Modal, Agent/MCP Drawer, Quick-Start, or Inspector Drawer |
| Top Bar **Agent / MCP** | Open the Agent & MCP Hub drawer from any screen (with live green dot when MCP Server is listening) |
| Top Bar **?** | Re-open the Quick-Start Guide & 1-Click Testnet Playground anytime |
| Top Bar **Volume** | Toggle optional subtle WebAudio synth ping for Whale Radar & Watchlist hits |
| Top Bar **Gauge** | Toggle live **FPS / tx/s / WS Latency / JS Heap MB** Performance HUD |
| Top Bar **Pause** | Freeze live animations while background telemetry, SQLite logging & alerts keep running |
| Top Bar **Sparkles** | Toggle **Reduced Motion** mode for low-power laptops |

- **Cold-Boot & Binary Size Optimization:** All 12 secondary decks (`3D Globe`, `Validators`, `Tokens`, `Token Launcher`, `NFT Studio`, `Vaults & Lending`, `Wallets`, `Institutional`, `RPC & Replay`, `Node Ops`, `Analytics`, `XRPL Academy`) are code-split via `React.lazy()` so startup only parses the Command Deck (~71% less startup JS), `dist-electron/main.js` is minified with `esbuild`, duplicate bundled `node_modules` are pruned from `app.asar`, and installers trim unused Chromium locales (`~108 MB` fast-mount Linux AppImage).

---

## Security & Vault Architecture

- **Process-Isolated Rust Cryptographic Vault (`rust-vault/xrpl-vault-sidecar`) & Strict Lock Privacy:** Secret seeds are encrypted at rest in `userData/wallet-vault-rust.enc.json` (`0600` permissions) using **Argon2id** (`64 MiB, 3 iterations`) + **AES-256-GCM** (retaining **128-bit post-quantum security** against Grover's algorithm). Decrypted keys live exclusively inside the separate native Rust process in `Zeroizing` buffers that deterministically wipe RAM to `0x00` on lock, timeout, or exit. When locked, the **Vault Locked Privacy Shield** hides all wallet addresses, balances, net worth, trustlines, NFTs & history behind the passphrase gate, clears cached renderer balances, and respects a persisted configurable **Auto-Lock Timeout** (`1m / 5m / 15m / 30m / 60m / 2h / Never`).
- **Zero-Trust Loopback MCP Server & Human-in-the-Loop Agent Guardrails:** The optional MCP server binds strictly to `127.0.0.1`, requires a rotatable 256-bit Bearer token (timing-safe comparison), allowlists read-only XRPL RPCs, enforces `VAULT_LOCKED` on portfolio/draft tools, redacts seeds from audit logs, and **never signs or broadcasts transactions autonomously** (`xrpl_draft_transaction` only opens the native Signing Modal for explicit user confirmation).
- **SHA-512 Integrity-Sealed `.xrplvault` Backups & Live PQ Exposure Scanner:** Export and restore portable encrypted backups sealed with a **SHA-512 cryptographic integrity hash** (Argon2id + AES-256-GCM ciphertext only—plaintext seeds are never written to disk), audit every account for on-ledger `SigningPubKey` exposure (`PQ-SHIELDED` receive-only cold storage vs. `PUBKEY EXPOSED` classical ECC), or print an offline Cold Recovery Sheet.
- **Exchange Destination-Tag Guard & X-Address Support:** Automatically warns before sending to known exchanges (Coinbase, Kraken, Bitstamp, Binance, Uphold, KuCoin, Crypto.com) or saved tagged contacts without a Destination Tag, and natively decodes XRPL X-Addresses.
- **Hardened Electron Session:** Strict CSP, `contextIsolation: true`, `nodeIntegration: false`, renderer `sandbox: true`, top-level navigation lock (`will-navigate`), and permission denial (permitting only Ledger USB `0x2c97` over WebHID and Trezor `0x1209`/`0x534c` over WebUSB).
- **Open-SDK Hardware & Air-Gapped Signing:** Connect **Ledger** directly over WebHID (`0x2c97`), detect **Trezor** via local Trezor Suite Bridge (`127.0.0.1:21325`) or WebUSB (`0x1209`/`0x534c`), pair **Keystone 3 Pro / Tangem / D'CENT / Ellipal / Xaman** cold wallets, export unsigned canonical `tx_json` QR codes, or combine M-of-N `SignerListSet` partial multi-signatures.
- **Human-in-the-Loop Pre-Flight Gate:** Every transaction runs live `Sequence`, `Fee` cap, unfunded-reserve, and `lsfRequireDestTag` checks before presenting a network-aware (`MAINNET` high-visibility alert vs. `TESTNET`/`DEVNET`) confirmation modal.

---

## Support & Donations

**XRPL Command Center** is 100% free and open-source. If you find it useful and want to support ongoing development, you can send an optional XRP / XRPL donation to:

```text
rNTfyfJaYFbcqSwTKxNwTC322zFziC5LiE
```

*(Classic XRPL address — no Destination Tag required.)*

---

## Contributing & Security

- **Contributing Guide:** See [CONTRIBUTING.md](CONTRIBUTING.md) for local Rust + Electron dev setup, testing checklist, and PR guidelines.
- **Security Policy:** See [SECURITY.md](SECURITY.md) for responsible disclosure and release binary verification instructions.

---

## License

Licensed under the [MIT License](LICENSE).
