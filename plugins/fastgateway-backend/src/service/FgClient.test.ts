import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { FgClient, FgUnauthorizedError } from './FgClient';

const server = setupServer();
beforeAll(() => server.listen());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const baseUrl = 'http://fg.test/api/v1';

describe('FgClient', () => {
  it('listProjectRoutes builds the correct query string and returns parsed body', async () => {
    server.use(
      http.get('http://fg.test/api/v1/projects/p1/routes', ({ request }) => {
        const url = new URL(request.url);
        expect(request.headers.get('Authorization')).toBe('Bearer integ-token');
        expect(url.searchParams.get('backend_service')).toBe('payments-api');
        expect(url.searchParams.get('backend_namespace')).toBe('payments');
        expect(url.searchParams.get('include_mirrors')).toBe('true');
        expect(url.searchParams.get('limit')).toBe('200');
        return HttpResponse.json({
          data: [{
            id: 'r1', name: 'route-a', status: 'active',
            config: { backends: [] }, domainId: 'd1',
            createdAt: '', updatedAt: '',
          }],
          pagination: { page: 1, limit: 200, total: 1, totalPages: 1 },
        });
      }),
    );
    const c = new FgClient({ baseUrl, timeoutMs: 1000, retries: 0 });
    const result = await c.listProjectRoutes('p1', 'integ-token', {
      backendService: 'payments-api',
      backendNamespace: 'payments',
      includeMirrors: true,
      limit: 200,
    });
    expect(result.data).toHaveLength(1);
    expect(result.data[0].name).toBe('route-a');
  });

  it('approveStage POSTs with the per-user token and returns FG body verbatim', async () => {
    server.use(
      http.post('http://fg.test/api/v1/approvals/a1/stages/s1/approve', ({ request }) => {
        expect(request.headers.get('Authorization')).toBe('Bearer user-pat');
        return HttpResponse.json({ id: 'a1', status: 'approved' });
      }),
    );
    const c = new FgClient({ baseUrl, timeoutMs: 1000, retries: 0 });
    const result = await c.approveStage('a1', 's1', 'user-pat');
    expect(result.status).toBe('approved');
  });

  it('throws FgUnauthorizedError on 401', async () => {
    server.use(http.get('http://fg.test/api/v1/auth/me', () => HttpResponse.json({}, { status: 401 })));
    const c = new FgClient({ baseUrl, timeoutMs: 1000, retries: 0 });
    await expect(c.getMe('bad-token')).rejects.toBeInstanceOf(FgUnauthorizedError);
  });

  it('retries on 5xx up to the configured count', async () => {
    let calls = 0;
    server.use(
      http.get('http://fg.test/api/v1/auth/me', () => {
        calls++;
        if (calls < 3) return HttpResponse.json({}, { status: 503 });
        return HttpResponse.json({ id: 'u1', email: 'a@b.c' });
      }),
    );
    const c = new FgClient({ baseUrl, timeoutMs: 1000, retries: 2 });
    const me = await c.getMe('t');
    expect(me.id).toBe('u1');
    expect(calls).toBe(3);
  });
});
