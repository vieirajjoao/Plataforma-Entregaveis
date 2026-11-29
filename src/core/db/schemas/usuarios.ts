import { pgTable, uuid, varchar, boolean, timestamp, index } from 'drizzle-orm/pg-core';
import { userRoleEnum } from './enums';

export const usuarios = pgTable(
  'usuarios',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    authUserId: uuid('auth_user_id').unique().notNull(),
    nome: varchar('nome', { length: 255 }).notNull(),
    email: varchar('email', { length: 255 }).unique(),
    login: varchar('login', { length: 100 }).unique(),
    role: userRoleEnum('role').notNull(),
    precisaTrocarSenha: boolean('precisa_trocar_senha').default(false).notNull(),
    ativo: boolean('ativo').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [index('usuarios_role_ativo_idx').on(table.role, table.ativo)]
);