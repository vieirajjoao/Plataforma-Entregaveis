import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
  type SessionActor,
} from '@/src/core/auth';
import type { turmas, usuarios } from '@/src/core/db/schemas';

vi.mock('./repository', () => ({
  atualizarStatusAtivo: vi.fn(),
  buscarUsuarioPorEmail: vi.fn(),
  buscarUsuarioPorId: vi.fn(),
  buscarUsuarioPorLogin: vi.fn(),
  inserirAlunoComMatriculaOpcional: vi.fn(),
  inserirUsuario: vi.fn(),
  listarDocentes: vi.fn(),
  marcarTrocaSenha: vi.fn(),
}));

vi.mock('@/src/modules/matriculas/repository', () => ({
  alunoPertenceATurmaDoProfessor: vi.fn(),
}));

vi.mock('@/src/modules/turmas/repository', () => ({
  buscarTurmaPorId: vi.fn(),
  possuiVinculoDocenteAtivo: vi.fn(),
}));

vi.mock('@/src/core/auth/provider', () => ({
  DOMINIO_INTERNO_ALUNO: 'aluno.entregaveis.local',
  atualizarSenhaAuth: vi.fn(),
  criarContaAuth: vi.fn(),
  deletarContaAuth: vi.fn(),
  gerarLinkRecuperacaoSenha: vi.fn(),
  gerarSenhaTemporaria: vi.fn(),
}));

vi.mock('@/src/core/email', async () => {
  const actual = await vi.importActual<typeof import('@/src/core/email')>('@/src/core/email');
  return {
    ...actual,
    enviarEmail: vi.fn(),
    montarEmailRecuperacaoSenha: vi.fn(actual.montarEmailRecuperacaoSenha),
  };
});

vi.mock('@/src/modules/auditoria/service', () => ({
  registrarAuditoria: vi.fn(),
}));

import {
  atualizarSenhaAuth,
  criarContaAuth,
  deletarContaAuth,
  gerarLinkRecuperacaoSenha,
  gerarSenhaTemporaria,
} from '@/src/core/auth/provider';
import { enviarEmail, montarEmailRecuperacaoSenha } from '@/src/core/email';
import { registrarAuditoria } from '@/src/modules/auditoria/service';
import { alunoPertenceATurmaDoProfessor } from '@/src/modules/matriculas/repository';
import { buscarTurmaPorId, possuiVinculoDocenteAtivo } from '@/src/modules/turmas/repository';
import {
  atualizarStatusAtivo,
  buscarUsuarioPorEmail,
  buscarUsuarioPorId,
  buscarUsuarioPorLogin,
  inserirAlunoComMatriculaOpcional,
  inserirUsuario,
  marcarTrocaSenha,
} from './repository';
import {
  alterarStatusUsuario,
  criarAluno,
  criarProfessor,
  resetarSenhaUsuario,
  solicitarRecuperacaoSenha,
  trocarPropriaSenha,
} from './service';

type UsuarioRow = typeof usuarios.$inferSelect;
type TurmaRow = typeof turmas.$inferSelect;

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const PROF_ID = '22222222-2222-4222-8222-222222222222';
const OUTRO_PROF_ID = '33333333-3333-4333-8333-333333333333';
const ALUNO_ID = '44444444-4444-4444-8444-444444444444';
const TURMA_ID = '55555555-5555-4555-8555-555555555555';
const AUTH_USER_ID = '66666666-6666-4666-8666-666666666666';
const SENHA_TEMP_MOCK = 'Temp#9876Ab!';

function criarAtor(overrides: Partial<SessionActor> = {}): SessionActor {
  return {
    id: ADMIN_ID,
    authUserId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    nome: 'Admin Principal',
    role: 'admin',
    ativo: true,
    precisaTrocarSenha: false,
    ...overrides,
  };
}

function criarUsuarioRow(overrides: Partial<UsuarioRow> = {}): UsuarioRow {
  const agora = new Date();
  return {
    id: ALUNO_ID,
    authUserId: AUTH_USER_ID,
    nome: 'Maria Silva',
    email: 'maria@escola.edu.br',
    login: 'maria.silva',
    role: 'aluno',
    precisaTrocarSenha: true,
    ativo: true,
    createdAt: agora,
    updatedAt: agora,
    deletedAt: null,
    ...overrides,
  };
}

function criarTurmaRow(overrides: Partial<TurmaRow> = {}): TurmaRow {
  const agora = new Date();
  return {
    id: TURMA_ID,
    nome: '1º Ano A',
    sala: 'Sala 01',
    periodoLetivo: '2026.2',
    professorResponsavelId: PROF_ID,
    ativa: true,
    createdAt: agora,
    updatedAt: agora,
    deletedAt: null,
    ...overrides,
  };
}

describe('modules/usuarios/service', () => {
  beforeEach(() => {
    vi.mocked(gerarSenhaTemporaria).mockReturnValue(SENHA_TEMP_MOCK);
    vi.mocked(criarContaAuth).mockResolvedValue(AUTH_USER_ID);
    vi.mocked(deletarContaAuth).mockResolvedValue(undefined);
    vi.mocked(atualizarSenhaAuth).mockResolvedValue(undefined);
    vi.mocked(registrarAuditoria).mockResolvedValue(undefined);
  });

  describe('criarProfessor', () => {
    it('rejeita e-mail duplicado com ConflictError sem criar conta no provedor de auth', async () => {
      const admin = criarAtor({ role: 'admin' });
      vi.mocked(buscarUsuarioPorEmail).mockResolvedValue(
        criarUsuarioRow({ id: PROF_ID, role: 'professor', email: 'carlos@escola.edu.br' })
      );

      await expect(
        criarProfessor(admin, { nome: 'Prof. Carlos', email: 'carlos@escola.edu.br' })
      ).rejects.toThrow(ConflictError);

      expect(criarContaAuth).not.toHaveBeenCalled();
      expect(inserirUsuario).not.toHaveBeenCalled();
    });

    it('cria professor, retorna senhaTemporaria e não inclui a senha nos metadados de auditoria', async () => {
      const admin = criarAtor({ role: 'admin' });
      const professorCriado = criarUsuarioRow({
        id: PROF_ID,
        nome: 'Prof. Carlos',
        email: 'carlos@escola.edu.br',
        login: null,
        role: 'professor',
      });

      vi.mocked(buscarUsuarioPorEmail).mockResolvedValue(null);
      vi.mocked(inserirUsuario).mockResolvedValue(professorCriado);

      const resultado = await criarProfessor(admin, {
        nome: 'Prof. Carlos',
        email: 'CARLOS@ESCOLA.EDU.BR',
      });

      expect(resultado).toEqual({
        usuario: professorCriado,
        senhaTemporaria: SENHA_TEMP_MOCK,
      });
      expect(criarContaAuth).toHaveBeenCalledWith('carlos@escola.edu.br', SENHA_TEMP_MOCK);
      expect(registrarAuditoria).toHaveBeenCalledOnce();

      const chamadaAuditoria = vi.mocked(registrarAuditoria).mock.calls[0]?.[0];
      expect(chamadaAuditoria?.acao).toBe('usuario.criar_professor');
      expect(JSON.stringify(chamadaAuditoria)).not.toContain(SENHA_TEMP_MOCK);
      expect(chamadaAuditoria?.metadados).not.toHaveProperty('senhaTemporaria');
    });

    it('executa rollback chamando deletarContaAuth quando inserirUsuario falha', async () => {
      const admin = criarAtor({ role: 'admin' });
      vi.mocked(buscarUsuarioPorEmail).mockResolvedValue(null);
      vi.mocked(inserirUsuario).mockRejectedValue(new Error('Erro de constraint no banco'));

      await expect(
        criarProfessor(admin, { nome: 'Prof. Carlos', email: 'carlos@escola.edu.br' })
      ).rejects.toThrow('Erro de constraint no banco');

      expect(deletarContaAuth).toHaveBeenCalledWith(AUTH_USER_ID);
      expect(registrarAuditoria).not.toHaveBeenCalled();
    });
  });

  describe('criarAluno', () => {
    it('rejeita e-mail duplicado e login duplicado com ConflictError', async () => {
      const professor = criarAtor({ id: PROF_ID, role: 'professor' });

      vi.mocked(buscarUsuarioPorEmail).mockResolvedValueOnce(
        criarUsuarioRow({ id: ALUNO_ID, role: 'aluno', email: 'joao@escola.edu.br' })
      );
      await expect(
        criarAluno(professor, { nome: 'João', email: 'joao@escola.edu.br' })
      ).rejects.toThrow(ConflictError);

      vi.mocked(buscarUsuarioPorEmail).mockResolvedValueOnce(null);
      vi.mocked(buscarUsuarioPorLogin).mockResolvedValueOnce({ id: ALUNO_ID });
      await expect(
        criarAluno(professor, { nome: 'João', login: 'joao.silva' })
      ).rejects.toThrow(ConflictError);

      expect(criarContaAuth).not.toHaveBeenCalled();
    });

    it('cria aluno sem e-mail usando domínio interno, retorna senhaTemporaria e não vaza senha na auditoria', async () => {
      const professor = criarAtor({ id: PROF_ID, role: 'professor' });
      const alunoCriado = criarUsuarioRow({
        email: null,
        login: 'pedro.2026',
        role: 'aluno',
      });

      vi.mocked(buscarUsuarioPorLogin).mockResolvedValue(null);
      vi.mocked(inserirAlunoComMatriculaOpcional).mockResolvedValue(alunoCriado);

      const resultado = await criarAluno(professor, {
        nome: 'Pedro Henrique',
        login: 'pedro.2026',
      });

      expect(resultado).toEqual({
        usuario: alunoCriado,
        senhaTemporaria: SENHA_TEMP_MOCK,
      });
      expect(criarContaAuth).toHaveBeenCalledWith(
        'pedro.2026@aluno.entregaveis.local',
        SENHA_TEMP_MOCK
      );
      expect(inserirAlunoComMatriculaOpcional).toHaveBeenCalledWith(
        {
          authUserId: AUTH_USER_ID,
          nome: 'Pedro Henrique',
          email: null,
          login: 'pedro.2026',
          precisaTrocarSenha: true,
        },
        undefined
      );
      expect(registrarAuditoria).toHaveBeenCalledOnce();

      const chamadaAuditoria = vi.mocked(registrarAuditoria).mock.calls[0]?.[0];
      expect(chamadaAuditoria?.acao).toBe('usuario.criar_aluno');
      expect(chamadaAuditoria?.metadados).toEqual({ login: 'pedro.2026', turmaId: null });
      expect(JSON.stringify(chamadaAuditoria)).not.toContain(SENHA_TEMP_MOCK);
      expect(chamadaAuditoria?.metadados).not.toHaveProperty('senhaTemporaria');
    });

    it('executa rollback compensatório chamando deletarContaAuth quando inserirAlunoComMatriculaOpcional falha sem turmaId', async () => {
      const professor = criarAtor({ id: PROF_ID, role: 'professor' });
      vi.mocked(buscarUsuarioPorLogin).mockResolvedValue(null);
      vi.mocked(inserirAlunoComMatriculaOpcional).mockRejectedValue(
        new Error('Falha ao inserir aluno')
      );

      await expect(
        criarAluno(professor, { nome: 'Pedro', login: 'pedro.2026' })
      ).rejects.toThrow('Falha ao inserir aluno');

      expect(deletarContaAuth).toHaveBeenCalledWith(AUTH_USER_ID);
      expect(registrarAuditoria).not.toHaveBeenCalled();
    });

    it('executa rollback compensatório chamando deletarContaAuth quando inserirAlunoComMatriculaOpcional falha com turmaId', async () => {
      const professor = criarAtor({ id: PROF_ID, role: 'professor' });

      vi.mocked(buscarTurmaPorId).mockResolvedValue(
        criarTurmaRow({ professorResponsavelId: PROF_ID })
      );
      vi.mocked(buscarUsuarioPorLogin).mockResolvedValue(null);
      vi.mocked(inserirAlunoComMatriculaOpcional).mockRejectedValue(
        new Error('Falha na transação de matrícula')
      );

      await expect(
        criarAluno(professor, {
          nome: 'Pedro',
          login: 'pedro.2026',
          turmaId: TURMA_ID,
        })
      ).rejects.toThrow('Falha na transação de matrícula');

      expect(inserirAlunoComMatriculaOpcional).toHaveBeenCalledWith(
        {
          authUserId: AUTH_USER_ID,
          nome: 'Pedro',
          email: null,
          login: 'pedro.2026',
          precisaTrocarSenha: true,
        },
        TURMA_ID
      );
      expect(deletarContaAuth).toHaveBeenCalledWith(AUTH_USER_ID);
      expect(registrarAuditoria).not.toHaveBeenCalled();
    });

    it('bloqueia professor sem vínculo na turma ao tentar criar aluno já matriculado', async () => {
      const professor = criarAtor({ id: PROF_ID, role: 'professor' });
      vi.mocked(buscarTurmaPorId).mockResolvedValue(
        criarTurmaRow({ professorResponsavelId: OUTRO_PROF_ID })
      );
      vi.mocked(possuiVinculoDocenteAtivo).mockResolvedValue(false);

      await expect(
        criarAluno(professor, {
          nome: 'Pedro',
          login: 'pedro.2026',
          turmaId: TURMA_ID,
        })
      ).rejects.toThrow(ForbiddenError);

      expect(criarContaAuth).not.toHaveBeenCalled();
      expect(inserirAlunoComMatriculaOpcional).not.toHaveBeenCalled();
    });

    it('repassa turmaId para inserirAlunoComMatriculaOpcional quando docente tem acesso à turma', async () => {
      const professor = criarAtor({ id: PROF_ID, role: 'professor' });
      const alunoCriado = criarUsuarioRow({ email: null, login: 'pedro.2026' });

      vi.mocked(buscarTurmaPorId).mockResolvedValue(
        criarTurmaRow({ professorResponsavelId: PROF_ID })
      );
      vi.mocked(buscarUsuarioPorLogin).mockResolvedValue(null);
      vi.mocked(inserirAlunoComMatriculaOpcional).mockResolvedValue(alunoCriado);

      const resultado = await criarAluno(professor, {
        nome: 'Pedro',
        login: 'pedro.2026',
        turmaId: TURMA_ID,
      });

      expect(resultado).toEqual({
        usuario: alunoCriado,
        senhaTemporaria: SENHA_TEMP_MOCK,
      });
      expect(inserirAlunoComMatriculaOpcional).toHaveBeenCalledWith(
        {
          authUserId: AUTH_USER_ID,
          nome: 'Pedro',
          email: null,
          login: 'pedro.2026',
          precisaTrocarSenha: true,
        },
        TURMA_ID
      );

      const chamadaAuditoria = vi.mocked(registrarAuditoria).mock.calls[0]?.[0];
      expect(chamadaAuditoria?.metadados).toEqual({ login: 'pedro.2026', turmaId: TURMA_ID });
      expect(JSON.stringify(chamadaAuditoria)).not.toContain(SENHA_TEMP_MOCK);
      expect(chamadaAuditoria?.metadados).not.toHaveProperty('senhaTemporaria');
    });
  });

  describe('resetarSenhaUsuario', () => {
    it('bloqueia professor tentando resetar senha de outro professor ou admin', async () => {
      const professor = criarAtor({ id: PROF_ID, role: 'professor' });

      vi.mocked(buscarUsuarioPorId).mockResolvedValueOnce(
        criarUsuarioRow({ id: OUTRO_PROF_ID, role: 'professor' })
      );
      await expect(
        resetarSenhaUsuario(professor, { usuarioId: OUTRO_PROF_ID })
      ).rejects.toThrow(ForbiddenError);

      vi.mocked(buscarUsuarioPorId).mockResolvedValueOnce(
        criarUsuarioRow({ id: ADMIN_ID, role: 'admin' })
      );
      await expect(resetarSenhaUsuario(professor, { usuarioId: ADMIN_ID })).rejects.toThrow(
        ForbiddenError
      );

      expect(atualizarSenhaAuth).not.toHaveBeenCalled();
    });

    it('bloqueia professor tentando resetar senha de aluno fora de suas turmas', async () => {
      const professor = criarAtor({ id: PROF_ID, role: 'professor' });
      vi.mocked(buscarUsuarioPorId).mockResolvedValue(
        criarUsuarioRow({ id: ALUNO_ID, role: 'aluno' })
      );
      vi.mocked(alunoPertenceATurmaDoProfessor).mockResolvedValue(false);

      await expect(resetarSenhaUsuario(professor, { usuarioId: ALUNO_ID })).rejects.toThrow(
        ForbiddenError
      );

      expect(alunoPertenceATurmaDoProfessor).toHaveBeenCalledWith(ALUNO_ID, PROF_ID);
      expect(atualizarSenhaAuth).not.toHaveBeenCalled();
    });

    it('permite admin resetar senha de qualquer usuário, marca precisaTrocarSenha = true e não audita a senha', async () => {
      const admin = criarAtor({ id: ADMIN_ID, role: 'admin' });
      const professorAlvo = criarUsuarioRow({
        id: PROF_ID,
        authUserId: AUTH_USER_ID,
        role: 'professor',
      });

      vi.mocked(buscarUsuarioPorId).mockResolvedValue(professorAlvo);
      vi.mocked(marcarTrocaSenha).mockResolvedValue({
        ...professorAlvo,
        precisaTrocarSenha: true,
      });

      const resultado = await resetarSenhaUsuario(admin, { usuarioId: PROF_ID });

      expect(resultado).toEqual({
        usuarioId: PROF_ID,
        senhaTemporaria: SENHA_TEMP_MOCK,
      });
      expect(atualizarSenhaAuth).toHaveBeenCalledWith(AUTH_USER_ID, SENHA_TEMP_MOCK);
      expect(marcarTrocaSenha).toHaveBeenCalledWith(PROF_ID, true);
      expect(registrarAuditoria).toHaveBeenCalledOnce();

      const chamadaAuditoria = vi.mocked(registrarAuditoria).mock.calls[0]?.[0];
      expect(chamadaAuditoria).toEqual({
        atorId: ADMIN_ID,
        acao: 'usuario.reset_senha',
        entidade: 'usuarios',
        entidadeId: PROF_ID,
        metadados: { roleAlvo: 'professor' },
      });
      expect(JSON.stringify(chamadaAuditoria)).not.toContain(SENHA_TEMP_MOCK);
    });

    it('lança NotFoundError quando usuário alvo não existe', async () => {
      const admin = criarAtor({ id: ADMIN_ID, role: 'admin' });
      vi.mocked(buscarUsuarioPorId).mockResolvedValue(null);

      await expect(resetarSenhaUsuario(admin, { usuarioId: ALUNO_ID })).rejects.toThrow(
        NotFoundError
      );
    });
  });

  describe('trocarPropriaSenha', () => {
    it('funciona mesmo quando o ator possui precisaTrocarSenha = true e marca precisaTrocarSenha = false', async () => {
      const alunoComTrocaPendente = criarAtor({
        id: ALUNO_ID,
        authUserId: AUTH_USER_ID,
        role: 'aluno',
        precisaTrocarSenha: true,
      });
      vi.mocked(marcarTrocaSenha).mockResolvedValue(
        criarUsuarioRow({ precisaTrocarSenha: false })
      );

      const resultado = await trocarPropriaSenha(alunoComTrocaPendente, {
        novaSenha: 'NovaSenha@2026',
      });

      expect(resultado).toEqual({ sucesso: true });
      expect(atualizarSenhaAuth).toHaveBeenCalledWith(AUTH_USER_ID, 'NovaSenha@2026');
      expect(marcarTrocaSenha).toHaveBeenCalledWith(ALUNO_ID, false);

      const chamadaAuditoria = vi.mocked(registrarAuditoria).mock.calls[0]?.[0];
      expect(chamadaAuditoria?.acao).toBe('usuario.trocar_propria_senha');
      expect(JSON.stringify(chamadaAuditoria)).not.toContain('NovaSenha@2026');
    });

    it('rejeita senha com menos de 8 caracteres com ValidationError', async () => {
      const aluno = criarAtor({ id: ALUNO_ID, role: 'aluno', precisaTrocarSenha: true });

      await expect(trocarPropriaSenha(aluno, { novaSenha: 'curta' })).rejects.toThrow(
        ValidationError
      );
      expect(atualizarSenhaAuth).not.toHaveBeenCalled();
    });
  });

  describe('alterarStatusUsuario', () => {
    it('impede admin de desativar a própria conta com ValidationError', async () => {
      const admin = criarAtor({ id: ADMIN_ID, role: 'admin' });

      await expect(
        alterarStatusUsuario(admin, { usuarioId: ADMIN_ID, ativo: false })
      ).rejects.toThrow(ValidationError);

      expect(atualizarStatusAtivo).not.toHaveBeenCalled();
      expect(registrarAuditoria).not.toHaveBeenCalled();
    });

    it('permite admin desativar outro usuário e registra auditoria', async () => {
      const admin = criarAtor({ id: ADMIN_ID, role: 'admin' });
      const atualizado = criarUsuarioRow({ id: PROF_ID, role: 'professor', ativo: false });
      vi.mocked(atualizarStatusAtivo).mockResolvedValue(atualizado);

      const resultado = await alterarStatusUsuario(admin, {
        usuarioId: PROF_ID,
        ativo: false,
      });

      expect(resultado).toEqual(atualizado);
      expect(atualizarStatusAtivo).toHaveBeenCalledWith(PROF_ID, false);
      expect(registrarAuditoria).toHaveBeenCalledWith({
        atorId: ADMIN_ID,
        acao: 'usuario.desativar',
        entidade: 'usuarios',
        entidadeId: PROF_ID,
      });
    });
  });

  describe('solicitarRecuperacaoSenha', () => {
    const MENSAGEM_GENERICA =
      'Se o e-mail estiver cadastrado e ativo, enviaremos as instruções de recuperação.';

    beforeEach(() => {
      vi.mocked(buscarUsuarioPorEmail).mockReset();
    });

    it('lança ValidationError quando o e-mail é inválido', async () => {
      await expect(
        solicitarRecuperacaoSenha({ email: 'email-invalido' }, 'https://app.escola.edu.br')
      ).rejects.toThrow(ValidationError);

      expect(buscarUsuarioPorEmail).not.toHaveBeenCalled();
      expect(gerarLinkRecuperacaoSenha).not.toHaveBeenCalled();
      expect(enviarEmail).not.toHaveBeenCalled();
      expect(registrarAuditoria).not.toHaveBeenCalled();
    });

    it('aplica anti-enumeração para usuário inexistente, inativo ou aluno sem enviar e-mail nem auditar', async () => {
      const casos = [
        null,
        criarUsuarioRow({
          id: PROF_ID,
          role: 'professor',
          email: 'inativo@escola.edu.br',
          ativo: false,
        }),
        criarUsuarioRow({
          id: ALUNO_ID,
          role: 'aluno',
          email: 'aluno@escola.edu.br',
          ativo: true,
        }),
      ];

      for (const usuarioMock of casos) {
        vi.mocked(buscarUsuarioPorEmail).mockResolvedValueOnce(usuarioMock);

        const resultado = await solicitarRecuperacaoSenha(
          { email: 'alvo@escola.edu.br' },
          'https://app.escola.edu.br'
        );

        expect(resultado).toEqual({ message: MENSAGEM_GENERICA });
      }

      expect(gerarLinkRecuperacaoSenha).not.toHaveBeenCalled();
      expect(montarEmailRecuperacaoSenha).not.toHaveBeenCalled();
      expect(enviarEmail).not.toHaveBeenCalled();
      expect(registrarAuditoria).not.toHaveBeenCalled();
    });

    it('gera link, envia e-mail e audita sem vazar o link para professor ou admin ativo', async () => {
      const linkGerado = 'https://auth.supabase.co/verify?token=segredo-recuperacao';

      for (const role of ['professor', 'admin'] as const) {
        vi.mocked(gerarLinkRecuperacaoSenha).mockClear();
        vi.mocked(montarEmailRecuperacaoSenha).mockClear();
        vi.mocked(enviarEmail).mockClear();
        vi.mocked(registrarAuditoria).mockClear();

        const usuarioAtivo = criarUsuarioRow({
          id: role === 'admin' ? ADMIN_ID : PROF_ID,
          nome: role === 'admin' ? 'Admin Escola' : 'Prof. Ana',
          email: `${role}@escola.edu.br`,
          role,
          ativo: true,
        });

        vi.mocked(buscarUsuarioPorEmail).mockResolvedValueOnce(usuarioAtivo);
        vi.mocked(gerarLinkRecuperacaoSenha).mockResolvedValueOnce(linkGerado);
        vi.mocked(enviarEmail).mockResolvedValueOnce({ id: 'email-123', provider: 'console' });

        const resultado = await solicitarRecuperacaoSenha(
          { email: `  ${role.toUpperCase()}@ESCOLA.EDU.BR ` },
          'https://app.escola.edu.br///'
        );

        expect(resultado).toEqual({ message: MENSAGEM_GENERICA });
        expect(gerarLinkRecuperacaoSenha).toHaveBeenCalledWith(
          `${role}@escola.edu.br`,
          'https://app.escola.edu.br/redefinir-senha'
        );
        expect(montarEmailRecuperacaoSenha).toHaveBeenCalledWith({
          to: `${role}@escola.edu.br`,
          nome: usuarioAtivo.nome,
          linkRecuperacao: linkGerado,
        });
        expect(enviarEmail).toHaveBeenCalledWith(
          expect.objectContaining({
            to: `${role}@escola.edu.br`,
            text: expect.stringContaining(linkGerado),
          })
        );
        expect(registrarAuditoria).toHaveBeenCalledWith({
          atorId: usuarioAtivo.id,
          acao: 'usuario.solicitar_recuperacao_senha',
          entidade: 'usuarios',
          entidadeId: usuarioAtivo.id,
          metadados: {},
        });

        const chamadaAuditoria = vi.mocked(registrarAuditoria).mock.calls[0]?.[0];
        expect(JSON.stringify(chamadaAuditoria)).not.toContain(linkGerado);
      }
    });
  });
});
