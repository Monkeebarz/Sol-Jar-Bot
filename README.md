# SOL Jar Bot

Solana tip jar management Discord bot for the E.P.I.C. (Elite Poker Inner Circle) server.

## Features

- Create SOL jars with USD goals
- Link Solana wallets to Discord accounts
- Auto-detect deposits (polls Solana blockchain every 30s)
- Track progress with visual progress bars
- Leaderboard for top contributors
- Withdraw funds to linked wallets

## Slash Commands

| Command | Description |
|---------|-------------|
| `/create_sol_jar` | Create a new SOL jar with a name, USD goal, and withdrawal address |
| `/link_soladdress` | Link a Solana wallet to your Discord account |
| `/my_wallets` | View all your linked Solana wallets |
| `/sol_jar_balance` | Check balance and progress of a jar |
| `/confirm` | Confirm a pending withdrawal |
| `/withdraw` | Withdraw funds from a jar you created |
| `/sol_jar_leaderboard` | View top contributors across all jars |
| `/sol_jar_help` | Show all available commands |

## Tech Stack

- **Runtime:** Node.js + TypeScript
- **Discord:** discord.js v14
- **Blockchain:** @solana/web3.js (mainnet RPC)
- **Database:** MySQL (raw mysql2/promise queries)

## Setup

1. Copy `.env.example` to `.env` and fill in your values
2. `npm install`
3. Set up MySQL database (tables auto-create on first run)
4. `npm run dev`

## Deployment

Deployed at: https://soljarbot-gzji96nr.manus.space

Wake it up by visiting the URL (takes 10-30s on cold start).

## Embed Style

- Solana branding (purple/green colors)
- SOL + USD values displayed
- Transaction IDs link to Solscan
- Custom neon jar thumbnail