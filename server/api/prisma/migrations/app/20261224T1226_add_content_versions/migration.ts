#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/569f58e29a149743fdfc56d0ceb422a762e233aebcdd189a637b04ed0127cbdf/contract';
import startContract from '../../snapshots/569f58e29a149743fdfc56d0ceb422a762e233aebcdd189a637b04ed0127cbdf/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/8cb636e909e42e303f465080ae72b45ce25dbb8836f948e9000876fade5a0b91/contract';
import endContract from '../../snapshots/8cb636e909e42e303f465080ae72b45ce25dbb8836f948e9000876fade5a0b91/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  col,
  fn,
  lit,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';
import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';

const { raw } = postgres({ contract: contractFromJson<End>(endContract) });

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'ContentType',
        columns: [
          col('fields', 'json', { notNull: true, codecRef: { codecId: 'pg/json@1' } }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['name'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'ContentVersion',
        columns: [
          col('entryId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('number', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('savedAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('savedBy', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('values', 'json', { notNull: true, codecRef: { codecId: 'pg/json@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'Media',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('height', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('savedBy', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('type', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('width', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['name'])],
      }),
      this.addColumn({
        schema: 'public',
        table: 'ContentEntry',
        column: col('draft', 'json', {
          notNull: true,
          default: lit({}),
          codecRef: { codecId: 'pg/json@1' },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'ContentEntry',
        column: col('publishedVersion', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'ContentEntry',
        column: col('savedAt', 'timestamptz(3)', {
          notNull: true,
          default: fn(sql`now()`),
          codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'ContentEntry',
        column: col('version', 'int4', {
          notNull: true,
          default: lit(1),
          codecRef: { codecId: 'pg/int4@1' },
        }),
      }),
      this.addUnique({
        schema: 'public',
        table: 'ContentVersion',
        constraint: 'ContentVersion_entryId_number_key',
        columns: ['entryId', 'number'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ContentVersion',
        index: 'ContentVersion_entryId_idx_8b42d1db',
        columns: ['entryId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ContentVersion',
        foreignKey: {
          name: 'ContentVersion_entryId_fkey',
          columns: ['entryId'],
          references: { schema: 'public', table: 'ContentEntry', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      // The two types that every project starts with. `locked` fields are the ones that the app reads.
      this.dataTransform(this.endContract, 'add-content-types', {
        check: () =>
          raw.sql`
            SELECT given.name FROM (VALUES ('announcement'), ('help-article')) AS given (name)
            WHERE given.name NOT IN (SELECT name FROM "public"."ContentType")
          `
            .returnsRow({ name: 'pg/text@1' })
            .build(),
        run: () =>
          raw.sql`
            INSERT INTO "public"."ContentType" (name, fields) VALUES
            ('announcement', '[
              {"name": "title", "kind": "text", "label": "Title", "required": true, "locked": true},
              {"name": "body", "kind": "markdown", "label": "Text", "locked": true},
              {"name": "image", "kind": "image", "label": "Picture", "locked": true},
              {"name": "ctaLabel", "kind": "text", "label": "Button", "locked": true},
              {"name": "ctaUrl", "kind": "link", "label": "Where the button leads", "locked": true}
            ]'),
            ('help-article', '[
              {"name": "title", "kind": "text", "label": "Title", "required": true},
              {"name": "body", "kind": "markdown", "label": "Text", "required": true}
            ]')
            ON CONFLICT (name) DO NOTHING
          `
            .affectedCount()
            .build(),
      }),
      // What is there already becomes the first version of each entry.
      this.dataTransform(this.endContract, 'add-first-versions', {
        check: () =>
          raw.sql`
            SELECT entry.slug FROM "public"."ContentEntry" AS entry WHERE NOT EXISTS (
              SELECT FROM "public"."ContentVersion" AS version WHERE version."entryId" = entry.id
            ) LIMIT 1
          `
            .returnsRow({ slug: 'pg/text@1' })
            .build(),
        run: [
          () =>
            raw.sql`
              UPDATE "public"."ContentEntry" SET
                draft = "values",
                "savedAt" = "updatedAt",
                "publishedVersion" = CASE WHEN "publishedAt" IS NULL THEN NULL ELSE 1 END
            `
              .affectedCount()
              .build(),
          () =>
            raw.sql`
              INSERT INTO "public"."ContentVersion" ("entryId", number, "values", "savedBy", "savedAt")
              SELECT id, 1, "values", 'Migration', "updatedAt" FROM "public"."ContentEntry"
            `
              .affectedCount()
              .build(),
        ],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
