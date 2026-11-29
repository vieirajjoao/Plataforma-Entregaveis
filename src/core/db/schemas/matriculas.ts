import { pgTable, uuid, timestamp, index, uniqueIndex } from 'drizzle-orm/pg-core';
import { matriculaStatusEnum } from './enums';
import { turmas } from './turmas';
import { usuarios } from './usuarios';

export const matriculas = pgTable(
  'matriculas',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    turmaId: uuid('turma_id')
      .references(() => turmas.id, { onDelete: 'restrict' })
      .notNull(),
    alunoId: uuid('aluno_id')
      .references(() => usuarios.id, { onDelete: 'restrict' })
      .notNull(),
    status: matriculaStatusEnum('status').default('ativa').notNull(),
    matriculadoEm: timestamp('matriculado_em', { withTimezone: true })
      .defaultNow()
      .notNull(),
    encerradoEm: timestamp('encerrado_em', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('matriculas_turma_aluno_uidx').on(table.turmaId, table.alunoId),
    index('matriculas_aluno_status_idx').on(table.alunoId, table.status),
  ]
);