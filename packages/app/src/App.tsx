import { createApp } from '@backstage/frontend-defaults';
import catalogPlugin from '@backstage/plugin-catalog/alpha';
import fastgatewayPlugin from '@fastgateway/plugin-backstage';
import { navModule } from './modules/nav';

export default createApp({
  features: [catalogPlugin, fastgatewayPlugin, navModule],
});
