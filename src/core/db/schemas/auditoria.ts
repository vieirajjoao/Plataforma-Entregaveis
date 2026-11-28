import { pgTable, uuid, varchar, jsonb, timestamp, index } from 'drizzle-orm/pg-core';
import { usuarios } from './usuarios';

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    atorId: uuid('ator_id')
      .references(() => usuarios.id, { onDelete: 'restrict' })
      .notNull(),
    acao: varchar('acao', { length: 100 }).notNull(), // Ex: 'usuario.reset_senha', 'turma.adicionar_substituto'
    entidade: varchar('entidade', { length: 60 }).notNull(),
    entidadeId: uuid('entidade_id').notNull(),
    metadados: jsonb('metadados').$type<Record<string, unknown>>().default({}).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('audit_logs_ator_idx').on(table.atorId),
    index('audit_logs_entidade_idx').on(table.entidade, table.entidadeId),
  ]
);