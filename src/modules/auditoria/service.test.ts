import { describe, expect, it, vi } from 'vitest';
import { ForbiddenError, UnauthorizedError, type SessionActor } from '@/src/core/auth';

const { limitMock, orderByMock, innerJoinMock, fromMock, selectMock } = vi.hoisted(() => {
  const limit = vi.fn();
  const orderBy = vi.fn(() => ({ limit }));
  const innerJoin = vi.fn(() => ({ orderBy }));
  const from = vi.fn(() => ({ innerJoin }));
  const select = vi.fn(() => ({ from }));
  return {
    limitMock: limit,
    orderByMock: orderBy,
    innerJoinMock: innerJoin,
    fromMock: from,
    selectMock: select,
  };
});

vi.mock('@/src/core/db', () => ({
  db: {
    select: selectMock,
    insert: vi.fn(),
  },
}));

import { listarLogsAuditoria } from './service';

function criarAtor(overrides: Partial<SessionActor> = {}): SessionActor {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    authUserId: '22222222-2222-4222-8222-222222222222',
    nome: 'Usuário',
    role: 'admin',
    ativo: true,
    precisaTrocarSenha: false,
    ...overrides,
  };
}

describe('modules/auditoria/service', () => {
  describe('listarLogsAuditoria', () => {
    it('bloqueia professor com ForbiddenError antes de consultar o banco', async () => {
      const professor = criarAtor({ role: 'professor' });

      await expect(listarLogsAuditoria(professor)).rejects.toThrow(ForbiddenError);
      expect(selectMock).not.toHaveBeenCalled();
    });

    it('bloqueia aluno com ForbiddenError antes de consultar o banco', async () => {
      const aluno = criarAtor({ role: 'aluno' });

      await expect(listarLogsAuditoria(aluno)).rejects.toThrow(ForbiddenError);
      expect(selectMock).not.toHaveBeenCalled();
    });

    it('bloqueia usuário não autenticado com UnauthorizedError antes de consultar o banco', async () => {
      await expect(listarLogsAuditoria(null)).rejects.toThrow(UnauthorizedError);
      expect(selectMock).not.toHaveBeenCalled();
    });

    it('permite admin e aplica limite seguro entre 1 e 200', async () => {
      const admin = criarAtor({ role: 'admin' });
      const logsMock = [
        {
          id: '33333333-3333-4333-8333-333333333333',
          acao: 'usuario.reset_senha',
          entidade: 'usuarios',
          entidadeId: '44444444-4444-4444-8444-444444444444',
          metadados: { roleAlvo: 'aluno' },
          createdAt: new Date(),
          atorId: admin.id,
          atorNome: admin.nome,
          atorRole: admin.role,
        },
      ];
      limitMock.mockResolvedValue(logsMock);

      const resultado = await listarLogsAuditoria(admin, 999);

      expect(resultado).toEqual(logsMock);
      expect(selectMock).toHaveBeenCalledOnce();
      expect(fromMock).toHaveBeenCalledOnce();
      expect(innerJoinMock).toHaveBeenCalledOnce();
      expect(orderByMock).toHaveBeenCalledOnce();
      expect(limitMock).toHaveBeenCalledWith(200);
    });
  });
});
