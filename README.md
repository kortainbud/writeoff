# Writeoff

Tax calculator for high-volume Solana memecoin traders. Paste your wallets, get your tax report. Any number of swaps, one price.

- Founder brief: `docs/brief/dev-brief-2026-11-26.pdf`
- Product blueprint (source of truth): `docs/BLUEPRINT.md`
- Agent rules: `CLAUDE.md`

## Layout

```
apps/web        Next.js app (dev port 5290)
apps/worker     job worker + CLI (Phase 1)
packages/engine pure calculation engine (no I/O)
packages/chain  Helius client, raw storage (Phase 1)
packages/db     Drizzle schema + migrations (Phase 1)
packages/shared money (decimal), tax years, error codes
```

## Commands

```
corepack enable        # once; uses the pnpm version pinned in package.json
pnpm install
pnpm dev               # web on http://localhost:5290
pnpm test              # vitest
pnpm typecheck         # tsc --noEmit across the workspace
pnpm lint
```

## Status (26 Nov 2026)

Phase 0 (foundations) in progress. Done: workspace, TypeScript/ESLint/Vitest, CI, destructive-command hook,
money and tax-year utilities, engine balance-delta extraction (ENG-001) with tests.
Next: Helius, Supabase Auth and price-source spikes (need accounts/keys), then Phase 1 ingestion.
