/**
 * Hand-written hooks for endpoints added to lib/api-spec/openapi.yaml after the
 * last orval run:
 *   POST /auth/request-code, POST /auth/verify-code,
 *   POST /memorials/{id}/switch-mode, POST /events
 *
 * After `pnpm --filter @workspace/api-spec run codegen` the generated client has
 * equivalent hooks (useRequestCode, useVerifyCode, useSwitchMemorialMode,
 * trackEvent). Then delete this file and its export in index.ts.
 */
import { useMutation, type UseMutationOptions } from "@tanstack/react-query";
import { customFetch } from "./custom-fetch";
import type {
  CreatorSession,
  Memorial,
  MemorialMode,
  RequestCodeInput,
  RequestCodeResult,
  TrackEventInput,
  VerifyCodeInput,
} from "./generated/api.schemas";

const json = { "Content-Type": "application/json" };

export const requestCode = (body: RequestCodeInput) =>
  customFetch<RequestCodeResult>("/api/auth/request-code", {
    method: "POST",
    headers: json,
    body: JSON.stringify(body),
  });

export const verifyCode = (body: VerifyCodeInput) =>
  customFetch<CreatorSession>("/api/auth/verify-code", {
    method: "POST",
    headers: json,
    body: JSON.stringify(body),
  });

export const switchMemorialMode = (id: number, mode: MemorialMode) =>
  customFetch<Memorial>(`/api/memorials/${id}/switch-mode`, {
    method: "POST",
    headers: json,
    body: JSON.stringify({ mode }),
  });

/** Fire-and-forget: metrics must never break the UI. */
export const trackEvent = (body: TrackEventInput): Promise<void> =>
  customFetch<void>("/api/events", {
    method: "POST",
    headers: json,
    body: JSON.stringify(body),
  }).then(
    () => undefined,
    () => undefined,
  );

export function useRequestCode(
  options?: UseMutationOptions<RequestCodeResult, Error, { data: RequestCodeInput }>,
) {
  return useMutation({ ...options, mutationFn: ({ data }) => requestCode(data) });
}

export function useVerifyCode(
  options?: UseMutationOptions<CreatorSession, Error, { data: VerifyCodeInput }>,
) {
  return useMutation({ ...options, mutationFn: ({ data }) => verifyCode(data) });
}

export function useSwitchMemorialMode(
  options?: UseMutationOptions<Memorial, Error, { id: number; data: { mode: MemorialMode } }>,
) {
  return useMutation({
    ...options,
    mutationFn: ({ id, data }) => switchMemorialMode(id, data.mode),
  });
}
