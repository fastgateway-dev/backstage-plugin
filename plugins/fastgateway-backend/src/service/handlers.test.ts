import express from 'express';
import request from 'supertest';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { TestDatabases } from '@backstage/backend-test-utils';
import { Encryptor } from './encryption';
import { FgClient } from './FgClient';
import { PatStore } from './PatStore';
import { ClusterMapper } from './ClusterMapper';
import { createHandlers } from './handlers';

const HEX_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
const fgServer = setupServer();
beforeAll(() => fgServer.listen());
afterEach(() => fgServer.resetHandlers());
afterAll(() => fgServer.close());

// TestDatabases.create must be called at module scope — calling it inside a
// test body causes Jest Circus to complain about hooks being registered inside tests.
const databases = TestDatabases.create({ ids: ['SQLITE_3'] });

async function setup() {
  const knex = await databases.init('SQLITE_3');
  const enc = new Encryptor(HEX_KEY);
  const store = new PatStore(knex, enc);
  await store.runMigrations();
  const fg = new FgClient({ baseUrl: 'http://fg.test/api/v1', timeoutMs: 1000, retries: 0 });
  const mapper = new ClusterMapper([{ clusterName: 'prod', projectId: 'p1' }]);

  const handlers = createHandlers({
    fg,
    store,
    mapper,
    integrationToken: 'integ',
    deepLinkBaseUrl: 'http://fg.acme',
    getUserEntityRef: (req: express.Request) => (req.headers['x-test-user'] as string) ?? null,
  });

  const app = express();
  app.use(express.json());
  app.get('/routes', handlers.listEntityRoutes);
  app.post('/approve', handlers.approveStage);
  app.post('/reject', handlers.rejectStage);
  app.get('/me', handlers.getUserConnection);
  app.put('/me', handlers.connectUser);
  app.delete('/me', handlers.disconnectUser);
  app.get('/health', handlers.health);
  return { app, store };
}

describe('handlers', () => {
  it('listEntityRoutes resolves clusterName via mapper, calls FG once per tuple, tags routes with role', async () => {
    fgServer.use(
      http.get('http://fg.test/api/v1/projects/p1/routes', ({ request }) => {
        const url = new URL(request.url);
        expect(url.searchParams.get('backend_service')).toBe('payments-api');
        expect(request.headers.get('Authorization')).toBe('Bearer integ');
        return HttpResponse.json({
          data: [
            {
              id: 'r1', name: 'route-a', status: 'active',
              domainId: 'd1', createdAt: '', updatedAt: '',
              config: {
                backends: [{ type: 'kubernetes', service: 'payments-api', namespace: 'payments', port: 8080, weight: 100 }],
                mirrors: [],
              },
            },
          ],
          pagination: { page: 1, limit: 200, total: 1, totalPages: 1 },
        });
      }),
    );
    const { app } = await setup();
    const res = await request(app).get('/routes')
      .set('x-test-user', 'user:default/alice')
      .query({
        tuples: JSON.stringify([
          // K8s-plugin-discovered: empty projectId, has clusterName
          { projectId: '', namespace: 'payments', service: 'payments-api', clusterName: 'prod' },
        ]),
      });
    expect(res.status).toBe(200);
    expect(res.body.matched).toHaveLength(1);
    expect(res.body.matched[0].matchRole).toBe('primary');
  });

  it('warns when a cluster has no mapping (still returns 200)', async () => {
    const { app } = await setup();
    const res = await request(app).get('/routes')
      .set('x-test-user', 'user:default/alice')
      .query({
        tuples: JSON.stringify([
          { projectId: '', namespace: 'n', service: 's', clusterName: 'unknown' },
        ]),
      });
    expect(res.status).toBe(200);
    expect(res.body.matched).toEqual([]);
    expect(res.body.clusters[0].error).toMatch(/not mapped/);
  });

  it('approveStage returns 412 when user has no PAT', async () => {
    const { app } = await setup();
    const res = await request(app).post('/approve')
      .set('x-test-user', 'user:default/alice')
      .send({ approvalId: 'a1', stageId: 's1' });
    expect(res.status).toBe(412);
    expect(res.body.code).toBe('TOKEN_NOT_CONFIGURED');
  });

  it('approveStage proxies with the user PAT and returns FG body', async () => {
    fgServer.use(
      http.post('http://fg.test/api/v1/approvals/a1/stages/s1/approve', ({ request }) => {
        expect(request.headers.get('Authorization')).toBe('Bearer secret-pat');
        return HttpResponse.json({ id: 'a1', status: 'approved' });
      }),
    );
    const { app, store } = await setup();
    await store.upsert('user:default/alice', { token: 'secret-pat', fgUserId: 'u1', fgUserEmail: 'a@b' });
    const res = await request(app).post('/approve')
      .set('x-test-user', 'user:default/alice')
      .send({ approvalId: 'a1', stageId: 's1' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('approved');
  });

  it('connectUser validates the token via /auth/me and stores it', async () => {
    fgServer.use(
      http.get('http://fg.test/api/v1/auth/me', () =>
        HttpResponse.json({ id: 'u1', email: 'alice@acme' })),
    );
    const { app, store } = await setup();
    const res = await request(app).put('/me')
      .set('x-test-user', 'user:default/alice')
      .send({ token: 'fg_pat_xxxxxxxxabcd' });
    expect(res.status).toBe(200);
    expect(res.body.connected).toBe(true);
    expect(res.body.fgUserEmail).toBe('alice@acme');
    expect((await store.get('user:default/alice'))?.token).toBe('fg_pat_xxxxxxxxabcd');
  });

  it('connectUser rejects an invalid token', async () => {
    fgServer.use(
      http.get('http://fg.test/api/v1/auth/me', () => HttpResponse.json({}, { status: 401 })),
    );
    const { app } = await setup();
    const res = await request(app).put('/me')
      .set('x-test-user', 'user:default/alice')
      .send({ token: 'bad' });
    expect(res.status).toBe(401);
  });

  it('disconnectUser removes the row', async () => {
    const { app, store } = await setup();
    await store.upsert('user:default/alice', { token: 't', fgUserId: 'u1', fgUserEmail: 'a@b' });
    const res = await request(app).delete('/me').set('x-test-user', 'user:default/alice');
    expect(res.status).toBe(204);
    expect(await store.get('user:default/alice')).toBeNull();
  });
});
