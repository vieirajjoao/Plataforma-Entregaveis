import type { usuarios } from '@/src/core/db/schemas';

export type UserRole = (typeof usuarios.$inferSelect)['role'];

export interface SessionActor {
  id: string;
  authUserId: string;
  nome: string;
  role: UserRole;
  ativo: boolean;
  precisaTrocarSenha: boolean;
}