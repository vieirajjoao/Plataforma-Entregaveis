import {
  pgTable,
  uuid,
  varchar,
  boolean,
  timestamp,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { docenteVinculoEnum } from './enums';
import { usuarios } from './usuarios';

export const turmas = pgTable(
  'turmas',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    nome: varchar('nome', { length: 255 }).notNull(),
    sala: varchar('sala', { length: 100 }).notNull(),
    periodoLetivo: varchar('periodo_letivo', { length: 20 }).notNull(), // Ex: 2026.2
    professorResponsavelId: uuid('professor_responsavel_id')
      .references(() => usuarios.id, { onDelete: 'restrict' })
      .notNull(),
    ativa: boolean('ativa').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    index('turmas_professor_ativa_idx').on(table.professorResponsavelId, table.ativa),
  ]
);

export const turmaDocentes = pgTable(
  'turma_docentes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    turmaId: uuid('turma_id')
      .references(() => turmas.id, { onDelete: 'restrict' })
      .notNull(),
    professorId: uuid('professor_id')
      .references(() => usuarios.id, { onDelete: 'restrict' })
      .notNull(),
    vinculo: docenteVinculoEnum('vinculo').default('substituto').notNull(),
    ativo: boolean('ativo').default(true).notNull(),
    validoAte: timestamp('valido_ate', { withTimezone: true }),
    concedidoPorId: uuid('concedido_por_id')
      .references(() => usuarios.id, { onDelete: 'restrict' })
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('turma_docentes_turma_professor_uidx').on(
      table.turmaId,
      table.professorId
    ),
    index('turma_docentes_professor_ativo_idx').on(table.professorId, table.ativo),
  ]
);