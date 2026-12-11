// AI Operating Layer: The Board Game. Content adapted from Coder's whitepaper
// "The AI Operating Layer" (https://coder.com/ai-operating-layer).

export const START_CASH = 1500;
export const GO_SALARY = 200;

// Upgrade levels = the five requirements of the AI Operating Layer.
export const LEVELS = [
  { key: 'contain', short: 'C', name: 'Contain the data', desc: 'Outbound access denied by default. Nothing leaves except through explicit, reviewable exceptions.' },
  { key: 'scope', short: 'S', name: 'Scope the access', desc: 'Every AI action sees only the data and systems granted for its task, nothing wider.' },
  { key: 'govern', short: 'G', name: 'Govern the models', desc: 'Only approved models run. Sensitive work routes to the compliant one by policy, not habit.' },
  { key: 'audit', short: 'A', name: 'Audit everything', desc: 'Every action leaves a durable record: what ran, what it touched, what it cost, who set it in motion.' },
  { key: 'spend', short: '$', name: 'Control the spend', desc: 'Cost visible by person, team, and task, with budgets and hard stops set in advance. This one pays a return.' },
];

export const GROUPS = {
  shadow:   { name: 'Shadow AI',            color: '#A19CC8', vel: 1, house: 50 },
  stack:    { name: 'Tech Stack',           color: '#B8D7F5', vel: 1, house: 50 },
  platform: { name: 'Platform Engineering', color: '#A4E8F2', vel: 2, house: 100 },
  agents:   { name: 'Agents',               color: '#FF8067', vel: 3, house: 100 },
  models:   { name: 'Models',               color: '#F08DFF', vel: 2, house: 150 },
  security: { name: 'Security',             color: '#2BB3A3', vel: 1, house: 150 },
  gov:      { name: 'AI Governance',        color: '#BC7CFF', vel: 2, house: 200 },
  layer:    { name: 'Operating Model',      color: '#7511E2', vel: 3, house: 200 },
  infra:    { name: 'Infrastructure',       color: '#4A408F', vel: 1 },
  util:     { name: 'Control Plane',        color: '#1D4D7D', vel: 1 },
};

const P = (name, group, price, rent, blurb) => ({ type: 'prop', name, group, price, rent, blurb });

export const BOARD = [
  { type: 'go', name: 'New Fiscal Quarter', blurb: 'Collect $200K budget. Fully governed initiatives pay a return.' },
  P('Consumer Chat Tab', 'shadow', 60, [2,10,30,90,160,250], 'Someone opened a browser tab and started pasting. Fast, useful, and completely outside the perimeter.'),
  { type: 'directive', name: 'Board Directive' },
  P('Expensed AI Subscriptions', 'shadow', 60, [4,20,60,180,320,450], 'Personal logins and expensed tools that never passed procurement. Nobody chose, so nobody can answer.'),
  { type: 'tax', name: 'Shadow AI Audit', amount: 200, blurb: 'Finance found 40 AI tools on expense reports. Pay $200K to sort it out. AI Governance owners pay half.' },
  { type: 'infra', name: 'Public Cloud', price: 200, blurb: 'Run AI in your own cloud account, under your policies.' },
  P('Application Layer', 'stack', 100, [6,30,90,270,400,550], 'A mature layer of the enterprise stack, governed because leaving it ungoverned became too costly.'),
  { type: 'agent', name: 'Agent Event' },
  P('Data Layer', 'stack', 100, [6,30,90,270,400,550], 'Customer records, source code, IP. The thing AI is most eager to read.'),
  P('Compute Layer', 'stack', 120, [8,40,100,300,450,600], 'GPUs, runtimes, egress, persistent state. AI touches all three layers and belongs to none.'),
  { type: 'jail', name: 'Incident Review', blurb: 'Postmortem in progress. Just visiting if you landed here.' },
  P('Self-Service Environments', 'platform', 140, [10,50,150,450,625,750], 'Template-driven environments in minutes instead of tickets that take weeks.'),
  { type: 'util', name: 'AI Gateway', price: 150, blurb: 'One governed path to every model: central auth, audit, and budgets. Rent = dice x 4 (x10 with both).' },
  P('Workspace Templates', 'platform', 140, [10,50,150,450,625,750], 'Infrastructure-as-code environments. Policy set once applies to every workspace that follows.'),
  P('Prebuilt Workspace Pools', 'platform', 160, [12,60,180,500,700,900], 'Ready-to-claim environments. Onboarding in seconds, not days.'),
  { type: 'infra', name: 'On-Prem Datacenter', price: 200, blurb: 'AI is pulling a lot of workloads back inside the datacenter.' },
  P('Coding Agents', 'agents', 180, [14,70,200,550,750,950], 'Agents that write code, run tests, and open PRs. A new class of actor with real privileges.'),
  { type: 'directive', name: 'Board Directive' },
  P('Headless Agents', 'agents', 180, [14,70,200,550,750,950], 'Agents triggered from CI/CD and APIs with no IDE attached. Running while you sleep.'),
  P('Sub-Agent Fleets', 'agents', 200, [16,80,220,600,800,1000], 'Fleets of agents acting on their own. Autonomous at scale needs enforced guardrails.'),
  { type: 'parking', name: 'Hackathon', blurb: 'Collect the Shadow AI fines pot. Good ideas come from tinkering.' },
  P('Frontier Models', 'models', 220, [18,90,250,700,875,1050], 'The most capable models. Worth it for the work that earns them.'),
  { type: 'agent', name: 'Agent Event' },
  P('Self-Hosted Models', 'models', 220, [18,90,250,700,875,1050], 'Inference that stays in-perimeter. Air-gap capable.'),
  P('Model Routing Policy', 'models', 240, [20,100,300,750,925,1100], 'Route each task to the model that matches it. Same work, a fraction of the cost.'),
  { type: 'infra', name: 'Air-Gapped Enclave', price: 200, blurb: 'For workloads that must never touch the internet.' },
  P('Egress Deny-by-Default', 'security', 260, [22,110,330,800,975,1150], 'Start closed. Data does not leave because there is nowhere for it to go.'),
  P('Task-Scoped Access', 'security', 260, [22,110,330,800,975,1150], 'The HR task sees one record, not the directory. The agent sees one repo, not the laptop.'),
  { type: 'util', name: 'Observability Stack', price: 150, blurb: 'Metrics, traces, and logs for every AI session. Rent = dice x 4 (x10 with both).' },
  P('Zero Keys in Workspaces', 'security', 280, [24,120,360,850,1025,1200], 'Model credentials live only in the control plane. Nothing to exfiltrate.'),
  { type: 'gotojail', name: 'Data Leak!', blurb: 'Data escaped the box. Go directly to Incident Review.' },
  P('Audit Trail', 'gov', 300, [26,130,390,900,1100,1275], 'Prompts, tool calls, and agent actions with user attribution. Compliance in seconds, not weeks.'),
  P('Budgets & Hard Stops', 'gov', 300, [26,130,390,900,1100,1275], 'Per-user and per-group spend limits enforced before the request goes out.'),
  { type: 'directive', name: 'Board Directive' },
  P('MCP Governance', 'gov', 320, [28,150,450,1000,1200,1400], 'Approved MCP servers and tools, with allow/deny lists by group.'),
  { type: 'infra', name: 'GPU Cluster', price: 200, blurb: 'Compute that accumulates cost faster than any previous infrastructure category.' },
  { type: 'agent', name: 'Agent Event' },
  P('Platform Team Ownership', 'layer', 350, [35,175,500,1100,1300,1500], 'A named owner with authority to bring tools inside fast, not only to refuse them.'),
  { type: 'tax', name: 'Runaway Token Bill', amount: 100, blurb: 'An agent looped all weekend. Pay $100K. AI Governance owners pay half.' },
  P('The Operating Rhythm', 'layer', 400, [50,200,600,1400,1700,2000], 'Discover, Onboard, Govern, Review. A loop that turns whether or not anything is on fire.'),
];

export const INFRA_RENT = [0, 25, 50, 100, 200];

export const ROLES = [
  { id: 'cto', name: 'CTO', perk: 'Board Whisperer', desc: '+$50K extra every New Fiscal Quarter.' },
  { id: 'ciso', name: 'CISO', perk: 'Blast Radius', desc: 'Incident losses are cut in half.' },
  { id: 'pe', name: 'Platform Engineer', perk: 'Golden Path', desc: 'Governance upgrades cost 25% less.' },
  { id: 'vpe', name: 'VP Engineering', perk: 'Ship It', desc: '+1 extra Velocity on every acquisition.' },
  { id: 'ai', name: 'Head of AI', perk: 'Model Whisperer', desc: 'Collect +25% rent on Agents and Models.' },
  { id: 'finops', name: 'FinOps Lead', perk: 'Hard Stops', desc: 'Audits and token bills cost half. Stacks with AI Governance.' },
];

export const PLAYER_COLORS = ['#F08DFF', '#A4E8F2', '#FF8067', '#BC7CFF', '#FFD27A', '#7CE3A1'];
export const PLAYER_NAMES = ['Ada', 'Grace', 'Linus', 'Margaret', 'Dennis', 'Barbara'];
