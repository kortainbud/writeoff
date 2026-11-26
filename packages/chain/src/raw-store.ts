import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { gzipSync } from "node:zlib";
import type { HistoryPage } from "./fetch-history";

/**
 * Raw transaction storage (BLUEPRINT ADR-006): gzipped JSON pages, keyed by wallet and slot range.
 * `LocalRawStore` is for the CLI and tests; a Supabase Storage implementation follows with the DB.
 */
export interface StoredPage {
  objectKey: string;
  sha256: string;
  bytes: number;
  txCount: number;
}

export interface RawPageStore {
  put(page: HistoryPage): Promise<StoredPage>;
}

export function pageObjectKey(page: HistoryPage): string {
  return `raw/${page.address}/${page.firstSlot}-${page.lastSlot}.json.gz`;
}

export function encodePage(page: HistoryPage): { body: Buffer; sha256: string } {
  const body = gzipSync(Buffer.from(JSON.stringify(page.transactions)), { level: 6 });
  return { body, sha256: createHash("sha256").update(body).digest("hex") };
}

export class LocalRawStore implements RawPageStore {
  constructor(private readonly root: string) {}

  async put(page: HistoryPage): Promise<StoredPage> {
    const objectKey = pageObjectKey(page);
    const { body, sha256 } = encodePage(page);
    const path = join(this.root, objectKey);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, body);
    return { objectKey, sha256, bytes: body.length, txCount: page.transactions.length };
  }
}
