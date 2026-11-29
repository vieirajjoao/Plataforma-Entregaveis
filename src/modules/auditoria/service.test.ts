import { describe, expect, it, vi } from 'vitest';
import { ForbiddenError, UnauthorizedError, type SessionActor } from '@/src/core/auth';

vi.mock('./repository', () => ({
  inserirAuditLog: vi.fn(),
  buscarLogsAuditoriaRecentes: vi.fn(),
}));

import { buscarLogsAuditoriaRecentes, inserirAuditLog } from './repository';
import { listarLogsAuditoria, registrarAuditoria } from './service';

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const ENTIDADE_ID = '44444444-4444-4444-8444-444444444444';

function criarAtor(overrides: Partial<SessionActor> = {}): SessionActor {
  return {
    id: ADMIN_ID,
    authUserId: '22222222-2222-4222-8222-222222222222',
    nome: 'Usuário',
    role: 'admin',
    ativo: true,
    precisaTrocarSenha: false,
    ...overrides,
  };
}

describe('modules/auditoria/service', () => {
  describe('registrarAuditoria', () => {
    it('repassa os dados completos e metadados fornecidos para inserirAuditLog', async () => {
      vi.mocked(inserirAuditLog).mockResolvedValue(undefined);

      await registrarAuditoria({
        atorId: ADMIN_ID,
        acao: 'usuario.reset_senha',
        entidade: 'usuarios',
        entidadeId: ENTIDADE_ID,
        metadados: { roleAlvo: 'aluno' },
      });

      expect(inserirAuditLog).toHaveBeenCalledWith({
        atorId: ADMIN_ID,
        acao: 'usuario.reset_senha',
        entidade: 'usuarios',
        entidadeId: ENTIDADE_ID,
        metadados: { roleAlvo: 'aluno' },
      });
    });

    it('aplica fallback de metadados: {} quando metadados não é informado', async () => {
      vi.mocked(inserirAuditLog).mockResolvedValue(undefined);

      await registrarAuditoria({
        atorId: ADMIN_ID,
        acao: 'usuario.desativar',
        entidade: 'usuarios',
        entidadeId: ENTIDADE_ID,
      });

      expect(inserirAuditLog).toHaveBeenCalledWith({
        atorId: ADMIN_ID,
        acao: 'usuario.desativar',
        entidade: 'usuarios',
        entidadeId: ENTIDADE_ID,
        metadados: {},
      });
    });
  });

  describe('listarLogsAuditoria', () => {
    it('bloqueia professor com ForbiddenError antes de consultar o repositório', async () => {
      const professor = criarAtor({ role: 'professor' });

      await expect(listarLogsAuditoria(professor)).rejects.toThrow(ForbiddenError);
      expect(buscarLogsAuditoriaRecentes).not.toHaveBeenCalled();
    });

    it('bloqueia aluno com ForbiddenError antes de consultar o repositório', async () => {
      const aluno = criarAtor({ role: 'aluno' });

      await expect(listarLogsAuditoria(aluno)).rejects.toThrow(ForbiddenError);
      expect(buscarLogsAuditoriaRecentes).not.toHaveBeenCalled();
    });

    it('bloqueia usuário não autenticado com UnauthorizedError antes de consultar o repositório', async () => {
      await expect(listarLogsAuditoria(null)).rejects.toThrow(UnauthorizedError);
      expect(buscarLogsAuditoriaRecentes).not.toHaveBeenCalled();
    });

    it('permite admin com limite padrão de 50 registros', async () => {
      const admin = criarAtor({ role: 'admin' });
      const logsMock = [
        {
          id: '33333333-3333-4333-8333-333333333333',
          acao: 'usuario.reset_senha',
          entidade: 'usuarios',
          entidadeId: ENTIDADE_ID,
          metadados: { roleAlvo: 'aluno' },
          createdAt: new Date(),
          atorId: admin.id,
          atorNome: admin.nome,
          atorRole: admin.role,
        },
      ];
      vi.mocked(buscarLogsAuditoriaRecentes).mockResolvedValue(logsMock);

      const resultado = await listarLogsAuditoria(admin);

      expect(resultado).toEqual(logsMock);
      expect(buscarLogsAuditoriaRecentes).toHaveBeenCalledWith(50);
    });

    it('aplica clamp de limite entre 1 e 200', async () => {
      const admin = criarAtor({ role: 'admin' });
      vi.mocked(buscarLogsAuditoriaRecentes).mockResolvedValue([]);

      await listarLogsAuditoria(admin, 999);
      expect(buscarLogsAuditoriaRecentes).toHaveBeenLastCalledWith(200);

      await listarLogsAuditoria(admin, 0);
      expect(buscarLogsAuditoriaRecentes).toHaveBeenLastCalledWith(1);

      await listarLogsAuditoria(admin, -25);
      expect(buscarLogsAuditoriaRecentes).toHaveBeenLastCalledWith(1);

      await listarLogsAuditoria(admin, 75);
      expect(buscarLogsAuditoriaRecentes).toHaveBeenLastCalledWith(75);
    });
  });
});
