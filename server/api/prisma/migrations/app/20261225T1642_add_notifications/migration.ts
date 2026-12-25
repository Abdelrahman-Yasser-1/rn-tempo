#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/6f269c42d617a53cb9b06c9045a58d3fed2160528366f142b5613c5014f1b1a6/contract';
import endContract from '../../snapshots/6f269c42d617a53cb9b06c9045a58d3fed2160528366f142b5613c5014f1b1a6/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/8cb636e909e42e303f465080ae72b45ce25dbb8836f948e9000876fade5a0b91/contract';
import startContract from '../../snapshots/8cb636e909e42e303f465080ae72b45ce25dbb8836f948e9000876fade5a0b91/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  col,
  fn,
  lit,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'Notification',
        columns: [
          col('adminId', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('automatic', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('link', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('takenBackAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('texts', 'json', { notNull: true, codecRef: { codecId: 'pg/json@1' } }),
          col('topic', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'NotificationReceipt',
        columns: [
          col('notificationId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('readAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('removedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('userId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['userId', 'notificationId'])],
      }),
      this.addColumn({
        schema: 'public',
        table: 'User',
        column: col('wantsNews', 'bool', {
          notNull: true,
          default: lit(true),
          codecRef: { codecId: 'pg/bool@1' },
        }),
      }),
      this.createIndex({
        schema: 'public',
        table: 'Notification',
        index: 'Notification_adminId_idx_530179db',
        columns: ['adminId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Notification',
        index: 'notification_by_person_3f121fbe',
        columns: ['userId', 'id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'NotificationReceipt',
        index: 'receipt_by_notification_53c28e63',
        columns: ['notificationId', 'readAt'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Notification',
        foreignKey: {
          name: 'Notification_adminId_fkey',
          columns: ['adminId'],
          references: { schema: 'public', table: 'Admin', columns: ['id'] },
          onDelete: 'setNull',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Notification',
        foreignKey: {
          name: 'Notification_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'NotificationReceipt',
        foreignKey: {
          name: 'NotificationReceipt_notificationId_fkey',
          columns: ['notificationId'],
          references: { schema: 'public', table: 'Notification', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'NotificationReceipt',
        foreignKey: {
          name: 'NotificationReceipt_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
