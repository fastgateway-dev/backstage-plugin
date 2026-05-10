import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('fg_user_tokens', table => {
    table.string('user_entity_ref', 512).primary();   // user:default/alice
    table.text('encrypted_token').notNullable();      // AES-256-GCM blob
    table.integer('key_version').notNullable().defaultTo(1);  // for future rotation
    table.string('fg_user_id', 64);
    table.string('fg_user_email', 256);
    table.string('token_last_four', 8);               // for display
    table.timestamp('last_validated_at');
    table.boolean('stale').notNullable().defaultTo(false);
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at').notNullable().defaultTo(knex.fn.now());
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTable('fg_user_tokens');
}
