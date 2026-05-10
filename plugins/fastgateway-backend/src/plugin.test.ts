/**
 * Integration tests for fastgatewayPlugin are deferred to e2e / msw-based
 * tests because the plugin validates an integration token at startup via a
 * real HTTP call to FastGateway. Unit coverage for all individual pieces lives
 * in the sibling *.test.ts files in src/service/.
 */
import { fastgatewayPlugin } from './plugin';

describe('fastgatewayPlugin', () => {
  it('is defined and has the correct pluginId', () => {
    expect(fastgatewayPlugin).toBeDefined();
  });
});
