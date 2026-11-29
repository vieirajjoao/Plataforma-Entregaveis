import { ForbiddenError, UnauthorizedError } from './errors';
import type { SessionActor, UserRole } from './types';

export type Permission =
  | 'admin:panel'
  | 'usuario:manage_all'
  | 'usuario:manage_alunos'
  | 'turma:read_all'
  | 'turma:manage_all'
  | 'turma:manage_own'
  | 'turma:manage_substitutos'
  | 'atividade:manage_own'
  | 'submissao:review_own'
  | 'submissao:create_own'
  | 'submissao:read_own'
  | 'auditoria:read';

export const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  admin: [
    'admin:panel',
    'usuario:manage_all',
    'usuario:manage_alunos',
    'turma:read_all',
    'turma:manage_all',
    'turma:manage_own',
    'turma:manage_substitutos',
    'atividade:manage_own',
    'submissao:review_own',
    'auditoria:read',
  ],
  professor: [
    'usuario:manage_alunos',
    'turma:manage_own',
    'atividade:manage_own',
    'submissao:review_own',
  ],
  aluno: ['submissao:create_own', 'submissao:read_own'],
};

export function temPermissao(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function exigirAutenticacao(
  actor: SessionActor | null | undefined,
  options?: { permitirTrocaSenhaPendente?: boolean }
): SessionActor {
  if (!actor) {
    throw new UnauthorizedError();
  }

  if (!actor.ativo) {
    throw new ForbiddenError('Sua conta está inativa.');
  }

  if (actor.precisaTrocarSenha && !options?.permitirTrocaSenhaPendente) {
    throw new ForbiddenError('É obrigatório alterar a senha temporária antes de continuar.');
  }

  return actor;
}

export function exigirPermissao(
  actor: SessionActor | null | undefined,
  permission: Permission
): SessionActor {
  const usuario = exigirAutenticacao(actor);

  if (!temPermissao(usuario.role, permission)) {
    throw new ForbiddenError();
  }

  return usuario;
}