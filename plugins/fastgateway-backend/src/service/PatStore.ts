import { Knex } from 'knex';
import { resolvePackagePath } from '@backstage/backend-plugin-api';
import { Encryptor } from './encryption';

export interface StoredPat {
  token: string;
  fgUserId: string;
  fgUserEmail: string;
  tokenLastFour: string;
  lastValidatedAt?: Date;
  stale: boolean;
}

interface UpsertInput {
  token: string;
  fgUserId: string;
  fgUserEmail: string;
}

const TABLE = 'fg_user_tokens';
const MIGRATIONS_DIR = resolvePackagePath(
  '@fastgateway/plugin-backstage-backend',
  'migrations',
);

export class PatStore {
  constructor(private readonly knex: Knex, private readonly enc: Encryptor) {}

  async runMigrations(): Promise<void> {
    await this.knex.migrate.latest({ directory: MIGRATIONS_DIR });
  }

  async get(userRef: string): Promise<StoredPat | null> {
    const row = await this.knex(TABLE).where({ user_entity_ref: userRef }).first();
    if (!row) return null;
    let token: string;
    try {
      token = this.enc.decrypt(row.encrypted_token);
    } catch {
      // Cannot decrypt: corrupted row or key rotated. Treat as not-connected
      // so the user can re-paste a token. Caller (handler) sees null and
      // returns TOKEN_NOT_CONFIGURED.
      return null;
    }
    return {
      token,
      fgUserId: row.fg_user_id,
      fgUserEmail: row.fg_user_email,
      tokenLastFour: row.token_last_four,
      lastValidatedAt: row.last_validated_at ? new Date(row.last_validated_at) : undefined,
      stale: !!row.stale,
    };
  }

  async upsert(userRef: string, input: UpsertInput): Promise<void> {
    const encrypted = this.enc.encrypt(input.token);
    const lastFour = input.token.slice(-4);
    const now = new Date();
    const existing = await this.knex(TABLE).where({ user_entity_ref: userRef }).first();
    if (existing) {
      await this.knex(TABLE).where({ user_entity_ref: userRef }).update({
        encrypted_token: encrypted,
        key_version: 1, // full rotation support is a v1.5 follow-up
        fg_user_id: input.fgUserId,
        fg_user_email: input.fgUserEmail,
        token_last_four: lastFour,
        last_validated_at: now,
        stale: false,
        updated_at: now,
      });
    } else {
      await this.knex(TABLE).insert({
        user_entity_ref: userRef,
        encrypted_token: encrypted,
        key_version: 1, // full rotation support is a v1.5 follow-up
        fg_user_id: input.fgUserId,
        fg_user_email: input.fgUserEmail,
        token_last_four: lastFour,
        last_validated_at: now,
        stale: false,
        created_at: now,
        updated_at: now,
      });
    }
  }

  async markStale(userRef: string): Promise<void> {
    await this.knex(TABLE).where({ user_entity_ref: userRef }).update({
      stale: true,
      updated_at: new Date(),
    });
  }

  async delete(userRef: string): Promise<void> {
    await this.knex(TABLE).where({ user_entity_ref: userRef }).delete();
  }
}
