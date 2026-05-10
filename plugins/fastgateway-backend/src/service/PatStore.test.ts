import { TestDatabaseId, TestDatabases } from '@backstage/backend-test-utils';
import { PatStore } from './PatStore';
import { Encryptor } from './encryption';

const HEX_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

describe.each(['SQLITE_3'] as TestDatabaseId[])('PatStore on %s', dbId => {
  const databases = TestDatabases.create({ ids: [dbId] });

  async function makeStore() {
    const knex = await databases.init(dbId);
    const enc = new Encryptor(HEX_KEY);
    const store = new PatStore(knex, enc);
    await store.runMigrations();
    return { store, knex };
  }

  it('saves and retrieves a token, returning decrypted plaintext', async () => {
    const { store } = await makeStore();
    await store.upsert('user:default/alice', {
      token: 'fg_pat_secret',
      fgUserId: 'u1',
      fgUserEmail: 'alice@acme',
    });
    const got = await store.get('user:default/alice');
    expect(got?.token).toBe('fg_pat_secret');
    expect(got?.fgUserEmail).toBe('alice@acme');
    expect(got?.tokenLastFour).toBe('cret');
  });

  it('returns null for unknown user', async () => {
    const { store } = await makeStore();
    expect(await store.get('user:default/bob')).toBeNull();
  });

  it('upsert overwrites the previous value', async () => {
    const { store } = await makeStore();
    await store.upsert('user:default/alice', { token: 'old', fgUserId: 'u1', fgUserEmail: 'a@b' });
    await store.upsert('user:default/alice', { token: 'new', fgUserId: 'u1', fgUserEmail: 'a@b' });
    expect((await store.get('user:default/alice'))?.token).toBe('new');
  });

  it('markStale updates the flag without losing the token', async () => {
    const { store } = await makeStore();
    await store.upsert('user:default/alice', { token: 't', fgUserId: 'u1', fgUserEmail: 'a@b' });
    await store.markStale('user:default/alice');
    const got = await store.get('user:default/alice');
    expect(got?.stale).toBe(true);
    expect(got?.token).toBe('t');
  });

  it('delete removes the row', async () => {
    const { store } = await makeStore();
    await store.upsert('user:default/alice', { token: 't', fgUserId: 'u1', fgUserEmail: 'a@b' });
    await store.delete('user:default/alice');
    expect(await store.get('user:default/alice')).toBeNull();
  });

  it('returns null when decrypt fails (corrupted row or rotated key)', async () => {
    const { store, knex } = await makeStore();
    await knex('fg_user_tokens').insert({
      user_entity_ref: 'user:default/alice',
      encrypted_token: 'v1.AAAA.BBBB.CCCC', // valid format, garbage payload
      fg_user_id: 'u1',
      fg_user_email: 'a@b',
      token_last_four: 'xxxx',
      stale: false,
      created_at: new Date(),
      updated_at: new Date(),
    });
    expect(await store.get('user:default/alice')).toBeNull();
  });
});
