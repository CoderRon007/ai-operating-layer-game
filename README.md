# AI Operating Layer: The Board Game

A Coder-branded, Monopoly-inspired arcade board game about AI governance, the tech stack, agents, security, and platform engineering. Play as a CTO, CISO, Platform Engineer, VP Engineering, Head of AI, or FinOps Lead and build the AI Operating Layer before incidents, runaway spend, and rivals take you out.

Content is adapted from Coder's whitepaper [The AI Operating Layer](https://coder.com/ai-operating-layer).

## How it plays

- **2 to 6 players**, pass-and-play on one screen. Any seat can be a CPU rival.
- **40-square board** with eight districts: Shadow AI, Tech Stack, Platform Engineering, Agents, Models, Security, AI Governance, and the Operating Model, plus four infrastructure sites (Public Cloud, On-Prem, Air-Gapped, GPU Cluster) and two control plane services (AI Gateway, Observability Stack).
- **Governance upgrades replace houses.** Each initiative upgrades five times, one per requirement: Contain the data, Scope the access, Govern the models, Audit everything, Control the spend. Fully governed initiatives pay a return every quarter.
- **Incidents target what you didn't govern.** Agent Event incidents map to the whitepaper's failure modes and charge you for every initiative missing the matching requirement.
- **Decisions.** Board Directives and Agent Events force tradeoffs between Budget, Velocity, and Exposure, then explain the layer-first answer.
- **Eras** follow the AI maturity curve: Prompting & Assistants, Internal Tooling, Autonomous at Scale.
- **Layer Codex** unlocks playbook pages as you play. The game ends with a Board Meeting quiz.
- **Win** on Enterprise Value = Budget + Assets + Velocity x 15 - Exposure x 10 + quiz bonus, or be the last company standing in Classic mode.
- Light and dark mode, sound toggle, keyboard (Space/Enter to roll or end turn), and autosave.

## Run locally

No build step. It's static HTML, CSS, and ES modules.

```sh
npm run dev   # serves on http://localhost:3000
```

## Deploy

Any static host works. On Vercel, import the repo with the **Other** framework preset, no build command, and the root directory as output.

## Project layout

```text
index.html      screens and layout
styles.css      Coder palette, light/dark themes, arcade effects
js/data.js      board, districts, roles, rents
js/cards.js     Agent Event and Board Directive cards
js/codex.js     Layer Codex entries, eras, Board Meeting quiz
js/app.js       game engine, rendering, CPU players
assets/         official Coder logos
```
