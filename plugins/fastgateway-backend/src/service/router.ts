import express, { Router } from 'express';
import { LoggerService } from '@backstage/backend-plugin-api';
import { Config } from '@backstage/config';
import { Knex } from 'knex';
import { FgClient } from './FgClient';
import { PatStore } from './PatStore';
import { ClusterMapper } from './ClusterMapper';
import { Encryptor } from './encryption';
import { createHandlers } from './handlers';

export interface RouterOptions {
  logger: LoggerService;
  config: Config;
  knex: Knex;
  /** Returns the Backstage user entity ref for the request, e.g. user:default/alice. */
  resolveUserRef: (req: express.Request) => Promise<string | null>;
}

export async function createRouter(opts: RouterOptions): Promise<Router> {
  const fgConfig = opts.config.getConfig('fastgateway');
  const baseUrl = fgConfig.getString('baseUrl').replace(/\/+$/, '') + '/api/v1';
  const integrationToken = fgConfig.getString('integrationUserToken');
  const encKey = fgConfig.getString('tokenEncryptionKey');
  const deepLinkBaseUrl =
    fgConfig.getOptionalString('deepLinkBaseUrl') ?? fgConfig.getString('baseUrl');
  const timeoutMs = fgConfig.getOptionalNumber('request.timeoutMs') ?? 5000;
  const retries = fgConfig.getOptionalNumber('request.retries') ?? 1;

  const mappingsRaw = fgConfig.getOptionalConfigArray('clusterMappings') ?? [];
  const mappings = mappingsRaw.map(m => ({
    clusterName: m.getString('clusterName'),
    projectId: m.getString('projectId'),
  }));

  const enc = new Encryptor(encKey);
  const store = new PatStore(opts.knex, enc);
  await store.runMigrations();

  const fg = new FgClient({ baseUrl, timeoutMs, retries });
  const mapper = new ClusterMapper(mappings);

  // Validate the integration token at startup so misconfig is loud.
  try {
    const me = await fg.getMe(integrationToken);
    opts.logger.info(
      `fastgateway: integration user authenticated as ${me.email} (${me.id})`,
    );
  } catch (e) {
    opts.logger.error(
      `fastgateway: integration token failed validation: ${(e as Error).message}`,
    );
    throw new Error(
      'fastgateway: integration user token rejected by FastGateway. Check FASTGATEWAY_INTEGRATION_TOKEN.',
    );
  }

  const handlers = createHandlers({
    fg,
    store,
    mapper,
    integrationToken,
    deepLinkBaseUrl,
    getUserEntityRef: req =>
      (req as express.Request & { userRef?: string }).userRef ?? null,
  });

  const router = Router();
  router.use(express.json());

  // Inject userRef into request before all handlers.
  router.use(async (req, _res, next) => {
    try {
      (req as express.Request & { userRef?: string }).userRef =
        (await opts.resolveUserRef(req)) ?? undefined;
    } catch (e) {
      opts.logger.warn(
        `fastgateway: resolveUserRef failed: ${(e as Error).message}`,
      );
    }
    next();
  });

  router.get('/entity-routes', handlers.listEntityRoutes);
  router.post('/approvals/approve', handlers.approveStage);
  router.post('/approvals/reject', handlers.rejectStage);
  router.get('/me', handlers.getUserConnection);
  router.put('/me', handlers.connectUser);
  router.delete('/me', handlers.disconnectUser);
  router.get('/health', handlers.health);
  router.get('/internal/scaffolder/user-pat', handlers.internalGetUserPat);

  // Echo configured deep link base URL so the frontend builds correct links.
  router.get('/info', (_req, res) => {
    res.json({
      baseUrl,
      deepLinkBaseUrl,
      mappedClusters: mapper.mappedClusterNames(),
    });
  });

  return router;
}
