import {
  DiscoveryApi,
  FetchApi,
  IdentityApi,
} from '@backstage/frontend-plugin-api';
import type { FastGatewayApi } from './types';
import type {
  EntityRoutesResponse,
  FgApproval,
  ResolvedTuple,
  UserConnectionState,
} from '@fastgateway/plugin-backstage-common';

export class FastGatewayClient implements FastGatewayApi {
  constructor(
    private readonly opts: {
      discovery: DiscoveryApi;
      fetch: FetchApi;
      identity: IdentityApi;
    },
  ) {}

  private async base(): Promise<string> {
    return this.opts.discovery.getBaseUrl('fastgateway');
  }

  private async req<T>(method: string, path: string, body?: unknown): Promise<T> {
    const base = await this.base();
    const res = await this.opts.fetch.fetch(`${base}${path}`, {
      method,
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (res.status === 204) return undefined as unknown as T;
    const text = await res.text();
    if (!res.ok) {
      throw Object.assign(new Error(`FastGateway plugin: ${res.status}`), {
        status: res.status,
        body: text ? safeJson(text) : undefined,
      });
    }
    return text ? (JSON.parse(text) as T) : ({} as T);
  }

  async getInfo() {
    return this.req<{ baseUrl: string; deepLinkBaseUrl: string; mappedClusters: string[] }>(
      'GET',
      '/info',
    );
  }

  async listEntityRoutes(tuples: ResolvedTuple[]): Promise<EntityRoutesResponse> {
    const qs = `?tuples=${encodeURIComponent(JSON.stringify(tuples))}`;
    return this.req<EntityRoutesResponse>('GET', `/entity-routes${qs}`);
  }

  async getApproval(approvalId: string) {
    return this.req<FgApproval>('GET', `/approvals/${encodeURIComponent(approvalId)}`);
  }

  async approveStage(approvalId: string, stageId: string, comment?: string) {
    return this.req<FgApproval>('POST', `/approvals/approve`, { approvalId, stageId, comment });
  }

  async rejectStage(approvalId: string, stageId: string, comment: string) {
    return this.req<FgApproval>('POST', `/approvals/reject`, { approvalId, stageId, comment });
  }

  async getMyConnection() {
    return this.req<UserConnectionState>('GET', '/me');
  }

  async connect(token: string) {
    return this.req<UserConnectionState>('PUT', '/me', { token });
  }

  async disconnect() {
    await this.req<void>('DELETE', '/me');
  }
}

function safeJson(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return s;
  }
}
