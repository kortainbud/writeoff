/**
 * @writeoff/engine: pure, deterministic calculation engine (BLUEPRINT ADR-011, ADR-012).
 * No I/O, no clocks, no randomness, no LLMs. Same inputs + ENGINE_VERSION → identical outputs.
 */
export const ENGINE_VERSION = "0.1.0";

export * from "./raw-tx";
export * from "./deltas";
export * from "./classify";
export * from "./registry/defaults";
export * from "./price";
export * from "./uk/matching";
export * from "./fifo";
export * from "./us/lots";
export * from "./uk/build";
export * from "./uk/summary";
export * from "./fixit";
