export { createApi, type Api, type ApiOptions, type Client } from "./client";
export { parseDraft, parseSSE, sendChat, type ChatDraft, type ChatEvent, type SendChatOptions } from "./chat";
export { ApiError, errorMessage, idempotencyKey, unwrap } from "./errors";
export { createTokenStore, type LoginData, type TokenStore } from "./tokens";
export type { components, paths } from "./schema";

import type { components } from "./schema";
type S = components["schemas"];
export type UserInfo = S["types.HttpUserInfoRespData"];
export type AdminUser = S["types.HttpAdminUser"];
export type Wallet = S["types.HttpGetUserWalletsRespData"];
export type HistoryEntry = S["types.HttpGetWalletBalanceHistoryData"];
export type WalletRequest = S["types.HttpWalletRequest"];
export type DashboardSummary = S["types.HttpDashboardSummary"];
export type AuditEntry = S["types.HttpAuditEntry"];

/** The currencies the backend accepts; keep in step with its currency package. */
export const CURRENCIES = ["usd", "ntd", "jpy", "cny"] as const;
