import { createApiRef } from '@backstage/frontend-plugin-api';
import type { FastGatewayApi } from './types';

export const fastgatewayApiRef = createApiRef<FastGatewayApi>({
  id: 'plugin.fastgateway.service',
});
