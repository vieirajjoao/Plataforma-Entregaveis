import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  timestamp,
  index,
} from 'drizzle-orm/pg-core';
import { atividadeStatusEnum } from './enums';
import { turmas } from './turmas';
import { usuarios } from './usuarios';

export const atividades = pgTable(
  'atividades',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    turmaId: uuid('turma_id')
      .references(() => turmas.id, { onDelete: 'restrict' })
      .notNull(),
    criadoPorId: uuid('criado_por_id')
      .references(() => usuarios.id, { onDelete: 'restrict' })
      .notNull(),
    titulo: varchar('titulo', { length: 255 }).notNull(),
    descricao: text('descricao').notNull(),
    dataLimite: timestamp('data_limite', { withTimezone: true }),
    permiteAtraso: boolean('permite_atraso').default(true).notNull(),
    status: atividadeStatusEnum('status').default('publicada').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    index('atividades_turma_status_idx').on(table.turmaId, table.status),
    index('atividades_turma_limite_idx').on(table.turmaId, table.dataLimite),
  ]
);