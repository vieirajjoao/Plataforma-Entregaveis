import {
  pgTable,
  uuid,
  varchar,
  text,
  integer,
  timestamp,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { submissaoStatusEnum } from './enums';
import { atividades } from './atividades';
import { usuarios } from './usuarios';

export const submissoes = pgTable(
  'submissoes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    atividadeId: uuid('atividade_id')
      .references(() => atividades.id, { onDelete: 'restrict' })
      .notNull(),
    alunoId: uuid('aluno_id')
      .references(() => usuarios.id, { onDelete: 'restrict' })
      .notNull(),
    textoResposta: text('texto_resposta').notNull(),
    status: submissaoStatusEnum('status').default('enviada').notNull(),
    feedbackProfessor: text('feedback_professor'),
    recebidoPorId: uuid('recebido_por_id').references(() => usuarios.id, {
      onDelete: 'restrict',
    }),
    recebidoEm: timestamp('recebido_em', { withTimezone: true }),
    enviadoEm: timestamp('enviado_em', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('submissoes_atividade_aluno_uidx').on(
      table.atividadeId,
      table.alunoId
    ),
    index('submissoes_atividade_status_idx').on(table.atividadeId, table.status),
  ]
);

export const anexos = pgTable(
  'anexos',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    submissaoId: uuid('submissao_id')
      .references(() => submissoes.id, { onDelete: 'restrict' })
      .notNull(),
    nomeOriginal: varchar('nome_original', { length: 255 }).notNull(),
    storageKey: text('storage_key').unique().notNull(),
    mimeType: varchar('mime_type', { length: 120 }).notNull(),
    tamanhoBytes: integer('tamanho_bytes').notNull(),
    enviadoPorId: uuid('enviado_por_id')
      .references(() => usuarios.id, { onDelete: 'restrict' })
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('anexos_submissao_idx').on(table.submissaoId)]
);