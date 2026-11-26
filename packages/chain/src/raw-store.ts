import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { readFile } from "node:fs/promises";
import { AppError } from "@writeoff/shared";
import type { RawTx } from "@writeoff/engine";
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
  /** Load and decode a stored page. */
  get(objectKey: string): Promise<RawTx[]>;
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

  async get(objectKey: string): Promise<RawTx[]> {
    return JSON.parse(gunzipSync(await readFile(join(this.root, objectKey))).toString()) as RawTx[];
  }
}

/**
 * Supabase Storage (private bucket `raw-tx`), via the Storage REST API with the secret key.
 * Server/worker only.
 */
export class SupabaseRawStore implements RawPageStore {
  constructor(
    private readonly url: string,
    private readonly secretKey: string,
    private readonly bucket = "raw-tx",
    private readonly fetchImpl: typeof fetch = fetch,
  ) {
    if (!url || !secretKey) throw new AppError("INTERNAL", "Supabase URL and secret key are required");
  }

  private headers(extra: Record<string, string> = {}) {
    return { apikey: this.secretKey, authorization: `Bearer ${this.secretKey}`, ...extra };
  }

  async put(page: HistoryPage): Promise<StoredPage> {
    const objectKey = pageObjectKey(page);
    const { body, sha256 } = encodePage(page);
    for (let attempt = 0; ; attempt++) {
      const res = await this.fetchImpl(`${this.url}/storage/v1/object/${this.bucket}/${objectKey}`, {
        method: "POST",
        headers: this.headers({ "content-type": "application/gzip", "x-upsert": "true" }),
        body: new Uint8Array(body),
      });
      if (res.ok) break;
      if (attempt >= 3 || (res.status < 500 && res.status !== 429)) {
        throw new AppError("INTERNAL", `raw page upload failed: HTTP ${res.status}`);
      }
      await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
    }
    return { objectKey, sha256, bytes: body.length, txCount: page.transactions.length };
  }

  async get(objectKey: string): Promise<RawTx[]> {
    const res = await this.fetchImpl(`${this.url}/storage/v1/object/${this.bucket}/${objectKey}`, { headers: this.headers() });
    if (!res.ok) throw new AppError("INTERNAL", `raw page download failed: HTTP ${res.status}`);
    return JSON.parse(gunzipSync(Buffer.from(await res.arrayBuffer())).toString()) as RawTx[];
  }
}
