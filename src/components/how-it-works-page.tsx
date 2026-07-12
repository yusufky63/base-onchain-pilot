import {
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  CircleDot,
  ExternalLink,
  FileSearch,
  KeyRound,
  LockKeyhole,
  Network,
  Plus,
  RadioTower,
  ScanSearch,
  ShieldCheck,
  WalletCards,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  B20_ACTIVATION_REGISTRY_ADDRESS,
  B20_FACTORY_ADDRESS,
  B20_POLICY_REGISTRY_ADDRESS,
} from "@/lib/b20/constants";
import { shortenAddress } from "@/lib/utils";

const workflow = [
  {
    icon: ScanSearch,
    title: "Read canonical state",
    description: "The app verifies the address with B20Factory, then reads variant, supply, roles, pause state, and policy bindings from Base.",
  },
  {
    icon: ShieldCheck,
    title: "Resolve authority",
    description: "Controls are enabled from the connected wallet's onchain roles. The token remains the source of truth.",
  },
  {
    icon: RadioTower,
    title: "Simulate the call",
    description: "Every write is executed as an RPC simulation first, including role, policy, pause, cap, and balance checks.",
  },
  {
    icon: WalletCards,
    title: "Sign and confirm",
    description: "The wallet submits the exact reviewed call. Onchain Pilot waits for the receipt and refreshes the live token state.",
  },
];

const capabilities = [
  { surface: "Factory", protocol: "Asset and Stablecoin creation with atomic init calls", status: "Available", tone: "live" },
  { surface: "Supply", protocol: "Mint, memo mint, burn, blocked burn, cap, batch mint", status: "Available", tone: "live" },
  { surface: "Operations", protocol: "Granular transfer, mint, and burn pause", status: "Available", tone: "live" },
  { surface: "Payments", protocol: "Transfer, allowance, transferFrom, memos, EIP-2612 permit", status: "Available", tone: "live" },
  { surface: "Metadata", protocol: "Name, symbol, contract URI, and Asset extra metadata", status: "Available", tone: "live" },
  { surface: "Access", protocol: "Role grants, hierarchy, self-renunciation, last-admin transition", status: "Available", tone: "live" },
  { surface: "Policies", protocol: "Create, manage, test, administer, and bind policies", status: "Available", tone: "live" },
  { surface: "Asset extensions", protocol: "Multiplier, conversions, announcements, batch issuance", status: "Available", tone: "live" },
  { surface: "Discovery", protocol: "Wallet balance scan and verified GeckoTerminal token search", status: "Available", tone: "live" },
  { surface: "Identity", protocol: "Forward-verified Basename resolution for connected wallets", status: "Available", tone: "live" },
  { surface: "Analytics", protocol: "GeckoTerminal price and OHLCV, liquidity, volume, holders, and transfers", status: "Available", tone: "live" },
] as const;

const roadmap = [
  {
    title: "EOA-only permit",
    description: "The B20 permit implementation accepts ECDSA signatures and does not accept ERC-1271 smart-account signatures.",
    label: "Protocol rule",
  },
  {
    title: "Self-declared currency",
    description: "A Stablecoin currency code is immutable but does not prove reserves, redemption, or an external registry relationship.",
    label: "Stablecoin",
  },
  {
    title: "External indexing",
    description: "Market search and charts use GeckoTerminal, while holder counters use Base Blockscout. Holder history, concentration, memo search, and announcement indexing still require dedicated infrastructure.",
    label: "Infrastructure",
  },
];

export function HowItWorksPage({
  onCreate,
  onImport,
}: {
  onCreate: () => void;
  onImport: () => void;
}) {
  return (
    <section className="canvas-section how-page">
      <header className="section-heading page-heading how-heading">
        <div>
          <p className="eyebrow">Product and protocol</p>
          <h1>How Onchain Pilot works</h1>
          <p className="section-description">
            A non-custodial B20 operations console. It reads Base directly, simulates each change, and leaves signing authority in your wallet.
          </p>
        </div>
        <div className="heading-actions">
          <Button onClick={onCreate} size="sm"><Plus size={16} /> Create token</Button>
          <Button onClick={onImport} size="sm" variant="secondary"><FileSearch size={16} /> Add token</Button>
        </div>
      </header>

      <section className="how-section">
        <div className="how-section-heading">
          <div>
            <p className="eyebrow">Transaction lifecycle</p>
            <h2>From address to confirmed receipt</h2>
          </div>
          <Network size={20} />
        </div>
        <ol className="workflow-grid">
          {workflow.map((step, index) => {
            const Icon = step.icon;
            return (
              <li key={step.title}>
                <span className="workflow-index">0{index + 1}</span>
                <Icon size={19} />
                <strong>{step.title}</strong>
                <p>{step.description}</p>
                {index < workflow.length - 1 ? <ArrowRight className="workflow-arrow" size={15} /> : null}
              </li>
            );
          })}
        </ol>
      </section>

      <section className="how-section">
        <div className="how-section-heading">
          <div>
            <p className="eyebrow">B20 capability map</p>
            <h2>What the product operates today</h2>
          </div>
          <BookOpenCheck size={20} />
        </div>
        <div className="capability-table" role="table" aria-label="B20 capability support">
          <div className="capability-head" role="row">
            <span role="columnheader">Surface</span>
            <span role="columnheader">B20 capability</span>
            <span role="columnheader">Product status</span>
          </div>
          {capabilities.map((capability) => (
            <div className="capability-row" role="row" key={capability.surface}>
              <strong role="cell">{capability.surface}</strong>
              <span role="cell">{capability.protocol}</span>
              <span className={`capability-status capability-${capability.tone}`} role="cell">
                {capability.tone === "live" ? <CheckCircle2 size={14} /> : <CircleDot size={14} />}
                {capability.status}
              </span>
            </div>
          ))}
        </div>
      </section>

      <div className="how-split">
        <section className="how-section how-protocol-section">
          <div className="how-section-heading">
            <div>
              <p className="eyebrow">Canonical surface</p>
              <h2>Base precompiles</h2>
            </div>
            <RadioTower size={20} />
          </div>
          <dl className="protocol-address-list">
            <div><dt>B20Factory</dt><dd><code>{shortenAddress(B20_FACTORY_ADDRESS, 8)}</code></dd></div>
            <div><dt>Activation Registry</dt><dd><code>{shortenAddress(B20_ACTIVATION_REGISTRY_ADDRESS, 8)}</code></dd></div>
            <div><dt>Policy Registry</dt><dd><code>{shortenAddress(B20_POLICY_REGISTRY_ADDRESS, 8)}</code></dd></div>
          </dl>
          <div className="protocol-links">
            <a href="https://docs.base.org/base-chain/specs/upgrades/beryl/b20" rel="noreferrer" target="_blank">B20 specification <ExternalLink size={14} /></a>
            <a href="https://github.com/base/base-std/tree/main/src/interfaces" rel="noreferrer" target="_blank">Interface source <ExternalLink size={14} /></a>
          </div>
        </section>

        <section className="how-section guardrail-section">
          <div className="how-section-heading">
            <div>
              <p className="eyebrow">Deliberate guardrails</p>
              <h2>High-impact actions stay explicit</h2>
            </div>
            <LockKeyhole size={20} />
          </div>
          <ul className="guardrail-list">
            <li><KeyRound size={15} /><span><strong>Permanent admin actions require a typed phrase</strong> and still pass the onchain sole-admin simulation.</span></li>
            <li><ShieldCheck size={15} /><span><strong>Freeze-and-seize is role gated</strong> and the simulation proves the target is denied by the sender policy.</span></li>
            <li><ScanSearch size={15} /><span><strong>Policy bindings validate existence</strong> before the reviewed token update is prepared.</span></li>
          </ul>
        </section>
      </div>

      <section className="how-section roadmap-section">
        <div className="how-section-heading">
          <div>
            <p className="eyebrow">Expansion path</p>
            <h2>Protocol boundaries that remain visible</h2>
          </div>
          <ArrowRight size={20} />
        </div>
        <div className="roadmap-list">
          {roadmap.map((item) => (
            <article key={item.title}>
              <span>{item.label}</span>
              <div><strong>{item.title}</strong><p>{item.description}</p></div>
            </article>
          ))}
        </div>
      </section>
    </section>
  );
}
