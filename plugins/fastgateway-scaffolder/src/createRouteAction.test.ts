import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { ConfigReader } from '@backstage/config';
import { createRouteAction } from './createRouteAction';
import { createMockActionContext } from '@backstage/plugin-scaffolder-node-test-utils';
import { ActionContext } from '@backstage/plugin-scaffolder-node';

const server = setupServer();
beforeAll(() => server.listen());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const config = new ConfigReader({
  fastgateway: {
    baseUrl: 'http://fg.test',
    deepLinkBaseUrl: 'http://fg.acme',
    integrationUserToken: 'integ',
    tokenEncryptionKey: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
  },
});

const fakeResolver = async (_userRef: string) => 'user-pat';

const mockUser = {
  entity: {
    metadata: { name: 'alice', namespace: 'default' },
    kind: 'User' as const,
    apiVersion: 'backstage.io/v1alpha1' as const,
    spec: { profile: {} },
  },
};

describe('fastgateway:route:create', () => {
  it('calls FG with the requesting user PAT and emits outputs', async () => {
    server.use(
      http.post('http://fg.test/api/v1/projects/p1/domains/d1/routes', async ({ request }) => {
        expect(request.headers.get('Authorization')).toBe('Bearer user-pat');
        const body = await request.json() as { name: string; config: { backends: Array<{ service: string }> } };
        expect(body.name).toBe('my-route');
        expect(body.config.backends[0].service).toBe('payments-api');
        return HttpResponse.json({ id: 'r1' }, { status: 201 });
      }),
    );
    const action = createRouteAction({ config, resolveUserPat: fakeResolver });
    const ctx = createMockActionContext({
      input: {
        projectId: 'p1',
        domainId: 'd1',
        routeName: 'my-route',
        teamId: 't1',
        pathType: 'Prefix',
        pathValue: '/foo',
        backendService: 'payments-api',
        backendNamespace: 'payments',
        backendPort: 8080,
        description: 'desc',
      },
      user: mockUser,
    });
    await action.handler(ctx as unknown as ActionContext<any, any>);
    expect(ctx.output).toHaveBeenCalledWith('routeId', 'r1');
    expect(ctx.output).toHaveBeenCalledWith(
      'routeUrl',
      expect.stringContaining('http://fg.acme/projects/p1/domains/d1/routes/r1'),
    );
  });

  it('fails clearly when user has no PAT', async () => {
    const action = createRouteAction({ config, resolveUserPat: async () => null });
    const ctx = createMockActionContext({
      input: {
        projectId: 'p1', domainId: 'd1', routeName: 'r', teamId: 't1',
        pathValue: '/foo', backendService: 'svc', backendNamespace: 'ns', backendPort: 80,
      },
      user: mockUser,
    });
    await expect(action.handler(ctx as unknown as ActionContext<any, any>)).rejects.toThrow(/PAT not configured/);
  });

  it('rejects securityMode=client (v1 unsupported)', async () => {
    const action = createRouteAction({ config, resolveUserPat: fakeResolver });
    const ctx = createMockActionContext({
      input: {
        projectId: 'p1', domainId: 'd1', routeName: 'r', teamId: 't1',
        pathValue: '/foo', backendService: 'svc', backendNamespace: 'ns', backendPort: 80,
        securityMode: 'client',
      },
      user: mockUser,
    });
    await expect(action.handler(ctx as unknown as ActionContext<any, any>)).rejects.toThrow(/securityMode "client".*not supported in v1/);
  });
});
