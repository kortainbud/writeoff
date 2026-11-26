// Worker entry (BLUEPRINT §6.3). Phase 1 adds pg-boss job handlers and the `writeoff calc` CLI.
import { ENGINE_VERSION } from "@writeoff/engine";

export const workerInfo = { engineVersion: ENGINE_VERSION } as const;
