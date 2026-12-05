type Db = { query(sql: string, params?: unknown[]): Promise<any[]> };
type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export const N8N_EVENTS_PATH: string;
export const MAX_ATTEMPTS: number;
export function signPayload(body: string, secret: string, timestamp?: number): string;
export function signWebhookJwt(body: string, secret: string, eventId: string, now?: number): string;
export function backoffSeconds(attempts: number): number;
export function mapProviderStatus(status: string | undefined): "queued" | "running" | "completed" | "failed" | "rejected" | "canceled";
export function retryOutbox(opts: { db: Db; fetchImpl?: FetchLike; n8nBaseUrl?: string; secret?: string; batch?: number }): Promise<{ delivered: number; failed: number; dead: number }>;
export function pollMediaJobs(opts: { db: Db; fetchImpl?: FetchLike; apiKey?: string; baseUrl?: string; batch?: number; staleMinutes?: number }): Promise<{ completed: number; rejected: number; failed: number; expired: number }>;
