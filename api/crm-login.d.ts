export function crmLogin(payload: unknown): Promise<{ ok: boolean; token?: string | null; expiresAt?: number | null; error?: string }>;
