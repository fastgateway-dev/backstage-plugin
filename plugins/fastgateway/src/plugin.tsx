import {
  ApiBlueprint,
  PageBlueprint,
  createFrontendPlugin,
  createApiFactory,
  discoveryApiRef,
  fetchApiRef,
  identityApiRef,
} from '@backstage/frontend-plugin-api';

import { fastgatewayApiRef } from './api/refs';
import { FastGatewayClient } from './api/FastGatewayClient';
import { rootRouteRef } from './routes';

const fastgatewayApi = ApiBlueprint.make({
  name: 'service',
  params: defineParams =>
    defineParams(
      createApiFactory({
        api: fastgatewayApiRef,
        deps: {
          discovery: discoveryApiRef,
          fetch: fetchApiRef,
          identity: identityApiRef,
        },
        factory: ({ discovery, fetch, identity }) =>
          new FastGatewayClient({ discovery, fetch, identity }),
      }),
    ),
});

export const fastgatewayPage = PageBlueprint.make({
  params: {
    path: '/fastgateway',
    routeRef: rootRouteRef,
    loader: () =>
      import('./components/SidebarPage/SidebarPage').then(m => (
        <m.FastGatewayPage />
      )),
  },
});

export const fastgatewayPlugin = createFrontendPlugin({
  pluginId: 'fastgateway',
  extensions: [fastgatewayApi, fastgatewayPage],
  routes: {
    root: rootRouteRef,
  },
});
