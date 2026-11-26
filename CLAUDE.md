# CLAUDE.md: Writeoff

Solana memecoin tax calculator (UK launch 11 Jan 2027, US 15 Mar 2027). Correctness of figures matters more than anything else.

## Read first
- `docs/BLUEPRINT.md`: source of truth (requirements IDs §5, architecture §6, data §7, design §9, API §10, security §11, tests §12).
- `docs/brief/`: founder brief (immutable input). If it conflicts with the blueprint, the blueprint's §2.5 resolutions win.

## Rules
1. Inspect the repo before changing it. Never assume a file, table or endpoint exists.
2. Follow the approved architecture (BLUEPRINT §6.8). Ask before material changes or new dependency categories.
3. Never invent tax treatment. Items tagged [ADVISER] stay configurable and use the documented default.
4. No floats in money or quantity paths: bigint base units or the Decimal wrapper.
5. No AI/LLM in classification, pricing or tax calculation (ADR-012).
6. Schema changes = migration + RLS policy + docs update. Never silent.
7. Destructive operations (drop/truncate, storage deletes, force-push, prod migrations, secrets, RLS, payments config, registry changes, engine version bumps) need explicit human approval.
8. Verify version-sensitive APIs (Helius, Supabase Auth, Stripe, Solana Pay, Next.js) against current docs.
9. Done = `pnpm typecheck` (tsc --noEmit), `pnpm lint`, `pnpm test` pass; UI screenshot-verified at 375 and 1440 in all states.
10. Report honestly what's incomplete or unverified. Never fabricate results.
11. Never log or send wallet addresses, emails or tokens to analytics or logs in clear.
