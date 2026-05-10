/*
 * Hi!
 *
 * Note that this is an EXAMPLE Backstage backend. Please check the README.
 *
 * Happy hacking!
 */

import { createBackend } from '@backstage/backend-defaults';
import { createBackendModule, coreServices } from '@backstage/backend-plugin-api';
import { scaffolderActionsExtensionPoint } from '@backstage/plugin-scaffolder-node/alpha';
import { createRouteAction } from '@fastgateway/plugin-backstage-scaffolder';
import nodeFetch from 'node-fetch';

const backend = createBackend();

backend.add(import('@backstage/plugin-app-backend'));
backend.add(import('@backstage/plugin-proxy-backend'));

// scaffolder plugin
backend.add(import('@backstage/plugin-scaffolder-backend'));
backend.add(import('@backstage/plugin-scaffolder-backend-module-github'));
backend.add(
  import('@backstage/plugin-scaffolder-backend-module-notifications'),
);

// techdocs plugin
backend.add(import('@backstage/plugin-techdocs-backend'));

// auth plugin
backend.add(import('@backstage/plugin-auth-backend'));
// See https://backstage.io/docs/backend-system/building-backends/migrating#the-auth-plugin
backend.add(import('@backstage/plugin-auth-backend-module-guest-provider'));
// See https://backstage.io/docs/auth/guest/provider

// catalog plugin
backend.add(import('@backstage/plugin-catalog-backend'));
backend.add(
  import('@backstage/plugin-catalog-backend-module-scaffolder-entity-model'),
);

// See https://backstage.io/docs/features/software-catalog/configuration#subscribing-to-catalog-errors
backend.add(import('@backstage/plugin-catalog-backend-module-logs'));

// permission plugin
backend.add(import('@backstage/plugin-permission-backend'));
// See https://backstage.io/docs/permissions/getting-started for how to create your own permission policy
backend.add(
  import('@backstage/plugin-permission-backend-module-allow-all-policy'),
);

// search plugin
backend.add(import('@backstage/plugin-search-backend'));

// search engine
// See https://backstage.io/docs/features/search/search-engines
backend.add(import('@backstage/plugin-search-backend-module-pg'));

// search collators
backend.add(import('@backstage/plugin-search-backend-module-catalog'));
backend.add(import('@backstage/plugin-search-backend-module-techdocs'));

// kubernetes plugin
backend.add(import('@backstage/plugin-kubernetes-backend'));

// notifications and signals plugins
backend.add(import('@backstage/plugin-notifications-backend'));
backend.add(import('@backstage/plugin-signals-backend'));

// mcp actions plugin
backend.add(import('@backstage/plugin-mcp-actions-backend'));

backend.add(import('@fastgateway/plugin-backstage-backend'));

// fastgateway scaffolder action module
backend.add(
  createBackendModule({
    pluginId: 'scaffolder',
    moduleId: 'fastgateway-actions',
    register(reg) {
      reg.registerInit({
        deps: {
          scaffolder: scaffolderActionsExtensionPoint,
          config: coreServices.rootConfig,
          discovery: coreServices.discovery,
          auth: coreServices.auth,
          logger: coreServices.logger,
        },
        async init({ scaffolder, config, discovery, auth, logger }) {
          scaffolder.addActions(
            createRouteAction({
              config,
              resolveUserPat: async userRef => {
                try {
                  const baseUrl = await discovery.getBaseUrl('fastgateway');
                  const { token } = await auth.getPluginRequestToken({
                    onBehalfOf: await auth.getOwnServiceCredentials(),
                    targetPluginId: 'fastgateway',
                  });
                  const res = await nodeFetch(`${baseUrl}/internal/scaffolder/user-pat`, {
                    headers: { Authorization: `Bearer ${token}` },
                  });
                  if (!res.ok) {
                    logger.warn(
                      `fastgateway scaffolder: user PAT lookup for ${userRef} returned ${res.status}. ` +
                        `This usually means the on-behalf-of token did not resolve to a user identity. ` +
                        `See docs/install.md "Scaffolder PAT resolution" section.`,
                    );
                    return null;
                  }
                  const json = (await res.json()) as { token: string };
                  return json.token ?? null;
                } catch (e) {
                  logger.warn(
                    `fastgateway scaffolder: PAT resolver threw for ${userRef}: ${(e as Error).message}`,
                  );
                  return null;
                }
              },
            }),
          );
        },
      });
    },
  }),
);

backend.start();
