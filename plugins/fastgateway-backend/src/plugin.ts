import {
  coreServices,
  createBackendPlugin,
} from '@backstage/backend-plugin-api';
import { createRouter } from './service/router';

/**
 * The FastGateway Backstage backend plugin. Proxies calls to FastGateway,
 * stores per-user PATs encrypted, validates configuration at startup.
 */
export const fastgatewayPlugin = createBackendPlugin({
  pluginId: 'fastgateway',
  register(env) {
    env.registerInit({
      deps: {
        logger: coreServices.logger,
        config: coreServices.rootConfig,
        database: coreServices.database,
        httpRouter: coreServices.httpRouter,
        userInfo: coreServices.userInfo,
        httpAuth: coreServices.httpAuth,
      },
      async init({ logger, config, database, httpRouter, userInfo, httpAuth }) {
        const knex = await database.getClient();
        const router = await createRouter({
          logger,
          config,
          knex,
          resolveUserRef: async req => {
            try {
              const credentials = await httpAuth.credentials(req, { allow: ['user'] });
              const info = await userInfo.getUserInfo(credentials);
              return info.userEntityRef;
            } catch {
              return null;
            }
          },
        });
        httpRouter.use(router);
        httpRouter.addAuthPolicy({ path: '/health', allow: 'unauthenticated' });
        // /internal/scaffolder/user-pat intentionally has no addAuthPolicy entry:
        // the default policy requires a valid Backstage token, and the handler
        // further requires a resolved user identity (service credentials yield no
        // userRef → 401). Backend-to-backend callers use getPluginRequestToken
        // which satisfies the default policy. This is the strongest gate this
        // version of @backstage/backend-plugin-api exposes (allow:'service' is not
        // supported until a later release).
      },
    });
  },
});
