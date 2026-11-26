# Database schema

Source of truth for the shape: `packages/db/src/schema.ts`. Design rationale: BLUEPRINT §7.
Migrations live in `packages/db/migrations/` and are reviewed SQL. Never edit an applied migration.

## Workflow

```
pnpm --filter @writeoff/db generate --name <change>   # writes SQL; review it
pnpm --filter @writeoff/db migrate                    # dev/staging only
```

Production migrations go through the approved release pipeline (BLUEPRINT §14). `drizzle-kit push` is blocked by the repo hook.

## Migrations

| # | File | Date | Contents |
|---|---|---|---|
| 0000 | `0000_init.sql` | 26 Nov 2026 | Phase 1 tables: shared chain data (`chain_wallets`, `raw_pages`, `transactions`, `tokens`, `price_sol_usd_minute`, `fx_rates_daily`, `token_prices`, `venue_registry`, `tax_parameters`) and user data (`users`, `wallets`, `import_jobs`, `events`, `event_legs`). RLS on all 14 tables, 16 policies. Applied to dev project `llgipllaskdykbetaace` (London). |

## Access model

| Tables | Signed-in user (incl. anonymous) | Signed out | Worker (DATABASE_URL / secret key) |
|---|---|---|---|
| Shared chain data | Read | None | Read/write |
| `users` | Own row: read, insert, update | None | Read/write |
| `wallets` | Own rows: read/write | None | Read/write |
| `import_jobs`, `events`, `event_legs` | Own rows: read only | None | Read/write |

Verified 26 Nov 2026 with two anonymous users via the REST API: own rows only, cross-user insert rejected (42501), signed-out reads empty, shared-table writes rejected.

## Known follow-ups

- **Partitioning:** `events`, `event_legs` (and later `disposals`, `matches`) should be hash-partitioned by `user_id` (BLUEPRINT §7.1) before the closed test. Deferred while tables hold only test data.
- **`users` column guard:** users can currently update `referral_code` and `referred_by_code` on their own row. Restrict these to the server (column privileges or a trigger) before referrals ship (GRW-002).
- **IDs:** `gen_random_uuid()` (v4) for now; switch to UUID v7 when on Postgres 18 or via a function.
