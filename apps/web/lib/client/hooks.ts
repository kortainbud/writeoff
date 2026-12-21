"use client";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { parseAsString, useQueryState } from "nuqs";
import { api, ApiError } from "./api";
import type { EventsPage, FixitItem, Me, Summary, TokenMeta } from "./types";

/** Global URL state (§9.2): ?year= persists across app routes. Empty = latest year. */
export function useYearParam() {
  return useQueryState("year", parseAsString.withDefault(""));
}

export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: () => api<Me>("/api/me"),
    // Poll while something is recalculating so "Recalculating" clears itself.
    refetchInterval: (q) => (q.state.data?.activeJob ? 2000 : false),
    retry: (n, e) => !(e instanceof ApiError && e.status === 401) && n < 2,
  });
}

export function useSummary(year: string) {
  return useQuery({
    queryKey: ["summary", year],
    queryFn: () => api<Summary>(`/api/summary${year ? `?year=${year}` : ""}`),
  });
}

export function useFixit(status: "open" | "answered" = "open") {
  return useQuery({
    queryKey: ["fixit", status],
    queryFn: () => api<{ items: FixitItem[]; counts: Record<string, number>; tokens: Record<string, TokenMeta> }>(`/api/fixit?status=${status}`),
  });
}

export function useEvents(params: Record<string, string | undefined>, opts: { limit?: number; enabled?: boolean } = {}) {
  const qs = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => !!e[1]));
  qs.set("limit", String(opts.limit ?? 200));
  return useInfiniteQuery({
    queryKey: ["events", qs.toString()],
    queryFn: ({ pageParam }) => api<EventsPage>(`/api/events?${qs}${pageParam ? `&cursor=${pageParam}` : ""}`),
    initialPageParam: "",
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: opts.enabled ?? true,
  });
}

export interface TokenRow extends TokenMeta { mint: string; sales: number; proceedsGbp: string | null; costGbp: string | null; gainGbp: string | null }
export function useTokens(year: string) {
  return useQuery({
    queryKey: ["tokens", year],
    queryFn: () => api<{ items: TokenRow[] }>(`/api/tokens?year=${year}`),
    enabled: !!year,
  });
}

export interface BillingStatus { open: boolean; plan: "standard" | "trencher" | "unlimited" | null; due: Record<string, number> }
/** Is this year's report unlocked, and what would each plan cost now? */
export function useBilling(year: string, enabled = true) {
  return useQuery({ queryKey: ["billing", year], queryFn: () => api<BillingStatus>(`/api/billing/status?year=${year}`), enabled: !!year && enabled });
}

/** After an answer or settings change: everything derived from the calculation is stale. */
export function useInvalidateCalc() {
  const qc = useQueryClient();
  return () => {
    for (const k of ["me", "summary", "fixit", "events", "tokens", "token"]) void qc.invalidateQueries({ queryKey: [k] });
  };
}
