import { describe, expect, it } from 'vitest';
import { ForbiddenError, UnauthorizedError } from './errors';
import {
  exigirAutenticacao,
  exigirPermissao,
  ROLE_PERMISSIONS,
  temPermissao,
  type Permission,
} from './permissions';
import type { SessionActor } from './types';

function criarAtor(overrides: Partial<SessionActor> = {}): SessionActor {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    authUserId: '22222222-2222-4222-8222-222222222222',
    nome: 'Usuário de Teste',
    role: 'professor',
    ativo: true,
    precisaTrocarSenha: false,
    ...overrides,
  };
}

describe('core/auth/permissions', () => {
  describe('temPermissao', () => {
    it('concede permissões administrativas e docentes ao admin, mas não permissões exclusivas de aluno', () => {
      const permitidasAdmin: Permission[] = [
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
      ];
      const negadasAdmin: Permission[] = ['submissao:create_own', 'submissao:read_own'];

      for (const perm of permitidasAdmin) {
        expect(temPermissao('admin', perm)).toBe(true);
      }
      for (const perm of negadasAdmin) {
        expect(temPermissao('admin', perm)).toBe(false);
      }
      expect(ROLE_PERMISSIONS.admin).toHaveLength(permitidasAdmin.length);
    });

    it('concede apenas permissões docentes ao professor e nega administrativas e de aluno', () => {
      const permitidasProfessor: Permission[] = [
        'usuario:manage_alunos',
        'turma:manage_own',
        'atividade:manage_own',
        'submissao:review_own',
      ];
      const negadasProfessor: Permission[] = [
        'admin:panel',
        'usuario:manage_all',
        'turma:read_all',
        'turma:manage_all',
        'turma:manage_substitutos',
        'submissao:create_own',
        'submissao:read_own',
        'auditoria:read',
      ];

      for (const perm of permitidasProfessor) {
        expect(temPermissao('professor', perm)).toBe(true);
      }
      for (const perm of negadasProfessor) {
        expect(temPermissao('professor', perm)).toBe(false);
      }
    });

    it('concede apenas permissões de entrega própria ao aluno e nega todas as demais', () => {
      const permitidasAluno: Permission[] = ['submissao:create_own', 'submissao:read_own'];
      const negadasAluno: Permission[] = [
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
      ];

      for (const perm of permitidasAluno) {
        expect(temPermissao('aluno', perm)).toBe(true);
      }
      for (const perm of negadasAluno) {
        expect(temPermissao('aluno', perm)).toBe(false);
      }
    });
  });

  describe('exigirAutenticacao', () => {
    it('lança UnauthorizedError quando ator é null ou undefined', () => {
      expect(() => exigirAutenticacao(null)).toThrow(UnauthorizedError);
      expect(() => exigirAutenticacao(undefined)).toThrow(UnauthorizedError);
    });

    it('lança ForbiddenError quando a conta está inativa', () => {
      const atorInativo = criarAtor({ ativo: false });

      expect(() => exigirAutenticacao(atorInativo)).toThrow(ForbiddenError);
      expect(() => exigirAutenticacao(atorInativo)).toThrow('Sua conta está inativa.');
    });

    it('bloqueia usuário com precisaTrocarSenha = true por padrão', () => {
      const atorComTrocaPendente = criarAtor({ precisaTrocarSenha: true });

      expect(() => exigirAutenticacao(atorComTrocaPendente)).toThrow(ForbiddenError);
      expect(() => exigirAutenticacao(atorComTrocaPendente)).toThrow(
        'É obrigatório alterar a senha temporária antes de continuar.'
      );
    });

    it('libera usuário com precisaTrocarSenha = true quando permitirTrocaSenhaPendente é true', () => {
      const atorComTrocaPendente = criarAtor({ precisaTrocarSenha: true });

      const resultado = exigirAutenticacao(atorComTrocaPendente, {
        permitirTrocaSenhaPendente: true,
      });

      expect(resultado).toBe(atorComTrocaPendente);
    });

    it('retorna o ator quando autenticado, ativo e sem pendência de senha', () => {
      const ator = criarAtor();
      expect(exigirAutenticacao(ator)).toBe(ator);
    });
  });

  describe('exigirPermissao', () => {
    it('lança UnauthorizedError quando não há ator autenticado', () => {
      expect(() => exigirPermissao(null, 'turma:manage_own')).toThrow(UnauthorizedError);
    });

    it('lança ForbiddenError quando o papel do ator não possui a permissão exigida', () => {
      const professor = criarAtor({ role: 'professor' });
      const aluno = criarAtor({ role: 'aluno' });

      expect(() => exigirPermissao(professor, 'auditoria:read')).toThrow(ForbiddenError);
      expect(() => exigirPermissao(professor, 'turma:manage_substitutos')).toThrow(ForbiddenError);
      expect(() => exigirPermissao(aluno, 'atividade:manage_own')).toThrow(ForbiddenError);
    });

    it('lança ForbiddenError mesmo com papel autorizado se a conta estiver inativa ou com troca de senha pendente', () => {
      const adminInativo = criarAtor({ role: 'admin', ativo: false });
      const adminTrocaPendente = criarAtor({ role: 'admin', precisaTrocarSenha: true });

      expect(() => exigirPermissao(adminInativo, 'admin:panel')).toThrow(ForbiddenError);
      expect(() => exigirPermissao(adminTrocaPendente, 'admin:panel')).toThrow(ForbiddenError);
    });

    it('retorna o ator quando possui a permissão solicitada', () => {
      const admin = criarAtor({ role: 'admin' });
      const aluno = criarAtor({ role: 'aluno' });

      expect(exigirPermissao(admin, 'auditoria:read')).toBe(admin);
      expect(exigirPermissao(aluno, 'submissao:create_own')).toBe(aluno);
    });
  });
});
