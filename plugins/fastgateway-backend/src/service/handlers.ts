import express from 'express';
import {
  EntityRoutesResponse,
  FgRoute,
  MatchRole,
  MatchedRoute,
  ResolvedTuple,
  UserConnectionState,
} from '@fastgateway/plugin-backstage-common';
import { FgClient, FgUnauthorizedError } from './FgClient';
import { PatStore } from './PatStore';
import { ClusterMapper } from './ClusterMapper';

export interface HandlerDeps {
  fg: FgClient;
  store: PatStore;
  mapper: ClusterMapper;
  integrationToken: string;
  deepLinkBaseUrl: string;
  /** Resolves the Backstage user from the request. Provided by plugin.ts. */
  getUserEntityRef: (req: express.Request) => string | null;
}

export interface Handlers {
  listEntityRoutes: express.RequestHandler;
  approveStage: express.RequestHandler;
  rejectStage: express.RequestHandler;
  getUserConnection: express.RequestHandler;
  connectUser: express.RequestHandler;
  disconnectUser: express.RequestHandler;
  health: express.RequestHandler;
  internalGetUserPat: express.RequestHandler;
}

export function createHandlers(deps: HandlerDeps): Handlers {
  const requireUser = (req: express.Request): string | null => deps.getUserEntityRef(req);

  return {
    // SECURITY NOTE: This endpoint queries FastGateway with the integration user's
    // privileged token. Any authenticated Backstage user can enumerate routes
    // across all configured projects by guessing (projectId, namespace, service)
    // tuples. v1 ships with this trust model documented in the README.
    //
    // For v1.5: inject `coreServices.permissions` into HandlerDeps, then call:
    //   await deps.permissions.authorize(
    //     [{ permission: fastgatewayRoutesReadPermission }],
    //     { credentials },
    //   );
    // at the start of this handler. Also consider taking an entityRef instead
    // of raw tuples and verifying the caller can read that entity.
    listEntityRoutes: async (req, res) => {
      const tuplesRaw = req.query.tuples;
      let tuples: ResolvedTuple[];
      try {
        tuples = JSON.parse(typeof tuplesRaw === 'string' ? tuplesRaw : '[]');
      } catch {
        res.status(400).json({ error: 'tuples query param must be JSON' });
        return;
      }
      if (!Array.isArray(tuples)) {
        res.status(400).json({ error: 'tuples must be an array' });
        return;
      }

      const clusters = new Map<
        string,
        { name: string; projectId?: string; routesFound: number; error?: string }
      >();
      const matched: MatchedRoute[] = [];
      const matchedKeys = new Set<string>();

      for (const t of tuples) {
        // Resolve projectId via ClusterMapper when frontend sent clusterName-only.
        let projectId = t.projectId;
        const key = t.clusterName ?? projectId ?? '(unknown)';
        if (!projectId && t.clusterName) {
          const mapped = deps.mapper.projectIdFor(t.clusterName);
          if (!mapped) {
            if (!clusters.has(key)) {
              clusters.set(key, {
                name: t.clusterName,
                routesFound: 0,
                error: `cluster "${t.clusterName}" not mapped to a FastGateway project`,
              });
            }
            continue;
          }
          projectId = mapped;
        }
        if (!projectId) continue;

        if (!clusters.has(key)) {
          clusters.set(key, {
            name: t.clusterName ?? '(annotated)',
            projectId,
            routesFound: 0,
          });
        }

        try {
          const list = await deps.fg.listProjectRoutes(projectId, deps.integrationToken, {
            backendService: t.service,
            backendNamespace: t.namespace,
            includeMirrors: true,
            limit: 200,
          });
          for (const route of list.data) {
            for (const m of routeMatches(route, { ...t, projectId })) {
              const dedupeKey = `${route.id}:${m.matchRole}`;
              if (matchedKeys.has(dedupeKey)) continue;
              matchedKeys.add(dedupeKey);
              matched.push(m);
              const c = clusters.get(key)!;
              c.routesFound += 1;
            }
          }
        } catch (e) {
          const c = clusters.get(key)!;
          c.error = (e as Error).message;
        }
      }

      const body: EntityRoutesResponse = {
        matched,
        clusters: Array.from(clusters.values()),
        tuplesTried: tuples,
      };
      res.json(body);
    },

    // SECURITY NOTE: For v1.5 wire fastgatewayApprovalsApprovePermission here
    // using the same pattern as listEntityRoutes above.
    approveStage: async (req, res) => {
      const userRef = requireUser(req);
      if (!userRef) {
        res.status(401).json({ error: 'unauthenticated' });
        return;
      }
      const stored = await deps.store.get(userRef);
      if (!stored || stored.stale) {
        res.status(412).json({
          code: 'TOKEN_NOT_CONFIGURED',
          error: stored?.stale ? 'token is stale; please reconnect' : 'no FastGateway PAT configured',
        });
        return;
      }
      try {
        const result = await deps.fg.approveStage(req.body.approvalId, req.body.stageId, stored.token, req.body.comment);
        res.status(200).json(result);
      } catch (e) {
        if (e instanceof FgUnauthorizedError) {
          await deps.store.markStale(userRef);
          res.status(412).json({ code: 'TOKEN_STALE', error: 'token rejected by FastGateway' });
          return;
        }
        res.status(502).json({ error: (e as Error).message });
      }
    },

    // SECURITY NOTE: For v1.5 wire fastgatewayApprovalsApprovePermission here
    // using the same pattern as listEntityRoutes above.
    rejectStage: async (req, res) => {
      const userRef = requireUser(req);
      if (!userRef) {
        res.status(401).json({ error: 'unauthenticated' });
        return;
      }
      const stored = await deps.store.get(userRef);
      if (!stored || stored.stale) {
        res.status(412).json({ code: 'TOKEN_NOT_CONFIGURED', error: 'no FastGateway PAT' });
        return;
      }
      if (!req.body.comment) {
        res.status(400).json({ error: 'comment required for reject' });
        return;
      }
      try {
        const result = await deps.fg.rejectStage(req.body.approvalId, req.body.stageId, stored.token, req.body.comment);
        res.status(200).json(result);
      } catch (e) {
        if (e instanceof FgUnauthorizedError) {
          await deps.store.markStale(userRef);
          res.status(412).json({ code: 'TOKEN_STALE', error: 'token rejected by FastGateway' });
          return;
        }
        res.status(502).json({ error: (e as Error).message });
      }
    },

    getUserConnection: async (req, res) => {
      const userRef = requireUser(req);
      if (!userRef) {
        res.status(401).json({ error: 'unauthenticated' });
        return;
      }
      const stored = await deps.store.get(userRef);
      const body: UserConnectionState = stored
        ? {
            connected: true,
            fgUserId: stored.fgUserId,
            fgUserEmail: stored.fgUserEmail,
            tokenLastFour: stored.tokenLastFour,
            lastValidatedAt: stored.lastValidatedAt?.toISOString(),
            stale: stored.stale,
          }
        : { connected: false };
      res.json(body);
    },

    connectUser: async (req, res) => {
      const userRef = requireUser(req);
      if (!userRef) {
        res.status(401).json({ error: 'unauthenticated' });
        return;
      }
      const token = req.body?.token;
      if (typeof token !== 'string' || token.length === 0) {
        res.status(400).json({ error: 'token required' });
        return;
      }
      try {
        const me = await deps.fg.getMe(token);
        await deps.store.upsert(userRef, { token, fgUserId: me.id, fgUserEmail: me.email });
        const body: UserConnectionState = {
          connected: true,
          fgUserId: me.id,
          fgUserEmail: me.email,
          tokenLastFour: token.slice(-4),
          lastValidatedAt: new Date().toISOString(),
          stale: false,
        };
        res.json(body);
      } catch (e) {
        if (e instanceof FgUnauthorizedError) {
          res.status(401).json({ error: 'token rejected by FastGateway' });
          return;
        }
        res.status(502).json({ error: (e as Error).message });
      }
    },

    disconnectUser: async (req, res) => {
      const userRef = requireUser(req);
      if (!userRef) {
        res.status(401).json({ error: 'unauthenticated' });
        return;
      }
      await deps.store.delete(userRef);
      res.status(204).send();
    },

    health: async (_req, res) => {
      try {
        const me = await deps.fg.getMe(deps.integrationToken);
        res.json({
          ok: true,
          integrationUser: { id: me.id, email: me.email },
          mappedClusters: deps.mapper.mappedClusterNames(),
        });
      } catch (e) {
        res.status(502).json({ ok: false, error: (e as Error).message });
      }
    },

    internalGetUserPat: async (req, res) => {
      const userRef = requireUser(req);
      if (!userRef) {
        res.status(401).json({ error: 'unauthenticated' });
        return;
      }
      const stored = await deps.store.get(userRef);
      if (!stored || stored.stale) {
        res.status(412).json({
          code: 'TOKEN_NOT_CONFIGURED',
          error: stored?.stale ? 'token is stale; please reconnect' : 'no FastGateway PAT configured',
        });
        return;
      }
      res.json({ token: stored.token });
    },
  };
}

function routeMatches(route: FgRoute, t: ResolvedTuple): MatchedRoute[] {
  const out: MatchedRoute[] = [];
  const backends = route.config?.backends ?? [];
  const mirrors = route.config?.mirrors ?? [];

  for (const b of backends) {
    if (b.type !== 'kubernetes') continue;
    if (b.service !== t.service || b.namespace !== t.namespace) continue;
    let role: MatchRole = 'primary';
    if (b.fallback) role = 'fallback';
    else {
      const nonFallback = backends.filter(x => x.type === 'kubernetes' && !x.fallback);
      if (nonFallback.length > 1) role = 'weighted';
    }
    out.push({ ...route, matchRole: role, matchWeight: b.weight, matchedTuple: t });
  }

  for (const m of mirrors) {
    if (m.service !== t.service || m.namespace !== t.namespace) continue;
    out.push({ ...route, matchRole: 'mirror', matchedTuple: t });
  }

  return out;
}
