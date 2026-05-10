import type { FgRouteList, FgApproval } from '@fastgateway/plugin-backstage-common';

export class FgError extends Error {
  constructor(public readonly status: number, message: string, public readonly bodyText?: string) {
    super(message);
    this.name = 'FgError';
  }
}
export class FgUnauthorizedError extends FgError {
  constructor(bodyText?: string) {
    super(401, 'FastGateway returned 401', bodyText);
    this.name = 'FgUnauthorizedError';
  }
}

export interface FgClientOptions {
  baseUrl: string;        // e.g. https://fg.acme/api/v1 (no trailing slash)
  timeoutMs?: number;
  retries?: number;
}

export interface ListRoutesQuery {
  backendService?: string;
  backendNamespace?: string;
  includeMirrors?: boolean;
  statuses?: string[];
  domainId?: string;
  teamId?: string;
  page?: number;
  limit?: number;
}

export interface FgUser {
  id: string;
  email: string;
  name?: string;
  role?: string;
}

export class FgClient {
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly retries: number;

  constructor(opts: FgClientOptions) {
    this.baseUrl = opts.baseUrl.replace(/\/+$/, '');
    this.timeoutMs = opts.timeoutMs ?? 5000;
    this.retries = opts.retries ?? 1;
  }

  async getMe(token: string): Promise<FgUser> {
    return this.request<FgUser>('GET', '/auth/me', token);
  }

  async listProjectRoutes(projectId: string, token: string, q: ListRoutesQuery): Promise<FgRouteList> {
    const params = new URLSearchParams();
    if (q.backendService) params.set('backend_service', q.backendService);
    if (q.backendNamespace) params.set('backend_namespace', q.backendNamespace);
    if (q.includeMirrors) params.set('include_mirrors', 'true');
    if (q.statuses?.length) params.set('status', q.statuses.join(','));
    if (q.domainId) params.set('domain_id', q.domainId);
    if (q.teamId) params.set('team_id', q.teamId);
    if (q.page) params.set('page', String(q.page));
    if (q.limit) params.set('limit', String(q.limit));
    const qs = params.toString();
    const path = `/projects/${encodeURIComponent(projectId)}/routes${qs ? `?${qs}` : ''}`;
    return this.request<FgRouteList>('GET', path, token);
  }

  async getApproval(approvalId: string, token: string): Promise<FgApproval> {
    return this.request<FgApproval>('GET', `/approvals/${encodeURIComponent(approvalId)}`, token);
  }

  async approveStage(approvalId: string, stageId: string, token: string, comment?: string): Promise<FgApproval> {
    return this.request<FgApproval>(
      'POST',
      `/approvals/${encodeURIComponent(approvalId)}/stages/${encodeURIComponent(stageId)}/approve`,
      token,
      comment ? { comment } : {},
    );
  }

  async rejectStage(approvalId: string, stageId: string, token: string, comment: string): Promise<FgApproval> {
    return this.request<FgApproval>(
      'POST',
      `/approvals/${encodeURIComponent(approvalId)}/stages/${encodeURIComponent(stageId)}/reject`,
      token,
      { comment },
    );
  }

  async createRoute(projectId: string, domainId: string, token: string, body: unknown): Promise<{ id: string }> {
    return this.request<{ id: string }>(
      'POST',
      `/projects/${encodeURIComponent(projectId)}/domains/${encodeURIComponent(domainId)}/routes`,
      token,
      body,
    );
  }

  private async request<T>(method: 'GET' | 'POST', path: string, token: string, body?: unknown): Promise<T> {
    let lastErr: unknown;
    for (let attempt = 0; attempt <= this.retries; attempt++) {
      try {
        return await this.attempt<T>(method, path, token, body);
      } catch (e) {
        lastErr = e;
        if (e instanceof FgUnauthorizedError) throw e;
        if (e instanceof FgError && e.status >= 500) continue;
        if ((e as { name?: string })?.name === 'AbortError') continue;
        throw e;
      }
    }
    throw lastErr;
  }

  private async attempt<T>(method: 'GET' | 'POST', path: string, token: string, body?: unknown): Promise<T> {
    const url = `${this.baseUrl}${path}`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), this.timeoutMs);
    try {
      const res = await fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          'User-Agent': 'backstage-fastgateway-plugin/0.1',
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: ctrl.signal,
      });
      const text = await res.text();
      if (res.status === 401) throw new FgUnauthorizedError(text);
      if (!res.ok) throw new FgError(res.status, `FastGateway ${res.status}`, text);
      return text ? (JSON.parse(text) as T) : ({} as T);
    } finally {
      clearTimeout(timer);
    }
  }
}
