import { describe, expect, it, vi } from 'vitest';
import {
  DomainError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
  type SessionActor,
} from '@/src/core/auth';
import type { anexos, atividades, matriculas, submissoes, turmas } from '@/src/core/db/schemas';

vi.mock('@/src/core/storage', async () => {
  const actual = await vi.importActual<typeof import('@/src/core/storage')>('@/src/core/storage');
  return {
    ...actual,
    criarUrlUploadAssinada: vi.fn(),
    criarUrlDownloadAssinada: vi.fn(),
    removerArquivoStorage: vi.fn(),
  };
});

vi.mock('./repository', () => ({
  atualizarRevisaoSubmissao: vi.fn(),
  atualizarTextoSubmissao: vi.fn(),
  buscarAnexoPorId: vi.fn(),
  buscarSubmissaoPorAtividadeEAluno: vi.fn(),
  buscarSubmissaoPorId: vi.fn(),
  deletarAnexoDb: vi.fn(),
  inserirAnexo: vi.fn(),
  inserirSubmissao: vi.fn(),
  listarAnexosDaSubmissao: vi.fn(),
  listarAnexosPorSubmissoes: vi.fn(),
  listarSubmissoesDaAtividade: vi.fn(),
}));

vi.mock('@/src/modules/atividades/repository', () => ({
  buscarAtividadePorId: vi.fn(),
}));

vi.mock('@/src/modules/matriculas/repository', () => ({
  buscarMatriculaAtiva: vi.fn(),
}));

vi.mock('@/src/modules/turmas/repository', () => ({
  buscarTurmaPorId: vi.fn(),
  possuiVinculoDocenteAtivo: vi.fn(),
}));

vi.mock('@/src/modules/auditoria/service', () => ({
  registrarAuditoria: vi.fn(),
}));

import {
  criarUrlDownloadAssinada,
  criarUrlUploadAssinada,
  removerArquivoStorage,
} from '@/src/core/storage';
import { buscarAtividadePorId } from '@/src/modules/atividades/repository';
import { registrarAuditoria } from '@/src/modules/auditoria/service';
import { buscarMatriculaAtiva } from '@/src/modules/matriculas/repository';
import { buscarTurmaPorId, possuiVinculoDocenteAtivo } from '@/src/modules/turmas/repository';
import {
  atualizarRevisaoSubmissao,
  atualizarTextoSubmissao,
  buscarAnexoPorId,
  buscarSubmissaoPorAtividadeEAluno,
  buscarSubmissaoPorId,
  deletarAnexoDb,
  inserirAnexo,
  inserirSubmissao,
  listarAnexosPorSubmissoes,
  listarSubmissoesDaAtividade,
} from './repository';
import {
  enviarOuEditarSubmissao,
  exigirAcessoLeituraAnexo,
  listarSubmissoesPorAtividade,
  obterUrlDownloadAnexo,
  registrarAnexoNaSubmissao,
  removerAnexoDaSubmissao,
  revisarSubmissao,
  solicitarUploadAnexo,
} from './service';

type AtividadeRow = typeof atividades.$inferSelect;
type SubmissaoRow = typeof submissoes.$inferSelect;
type AnexoRow = typeof anexos.$inferSelect;
type TurmaRow = typeof turmas.$inferSelect;
type MatriculaRow = typeof matriculas.$inferSelect;

const TURMA_ID = '11111111-1111-4111-8111-111111111111';
const ATIVIDADE_ID = '22222222-2222-4222-8222-222222222222';
const SUBMISSAO_ID = '33333333-3333-4333-8333-333333333333';
const ANEXO_ID = '44444444-4444-4444-8444-444444444444';
const ALUNO_ID = '55555555-5555-4555-8555-555555555555';
const OUTRO_ALUNO_ID = '66666666-6666-4666-8666-666666666666';
const PROF_ID = '77777777-7777-4777-8777-777777777777';
const PROF_EXTERNO_ID = '88888888-8888-4888-8888-888888888888';
const ADMIN_ID = '99999999-9999-4999-8999-999999999999';

function criarAtor(overrides: Partial<SessionActor> = {}): SessionActor {
  return {
    id: ALUNO_ID,
    authUserId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    nome: 'Aluno Teste',
    role: 'aluno',
    ativo: true,
    precisaTrocarSenha: false,
    ...overrides,
  };
}

function criarTurmaRow(overrides: Partial<TurmaRow> = {}): TurmaRow {
  const agora = new Date();
  return {
    id: TURMA_ID,
    nome: '3º Ano A',
    sala: 'Sala 10',
    periodoLetivo: '2026.2',
    professorResponsavelId: PROF_ID,
    ativa: true,
    createdAt: agora,
    updatedAt: agora,
    deletedAt: null,
    ...overrides,
  };
}

function criarAtividadeRow(overrides: Partial<AtividadeRow> = {}): AtividadeRow {
  const agora = new Date();
  return {
    id: ATIVIDADE_ID,
    turmaId: TURMA_ID,
    criadoPorId: PROF_ID,
    titulo: 'Entrega TCC Parte 1',
    descricao: 'Enviar resumo e referências.',
    dataLimite: new Date(Date.now() + 86_400_000),
    permiteAtraso: false,
    status: 'publicada',
    createdAt: agora,
    updatedAt: agora,
    deletedAt: null,
    ...overrides,
  };
}

function criarMatriculaRow(): MatriculaRow {
  return {
    id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    turmaId: TURMA_ID,
    alunoId: ALUNO_ID,
    status: 'ativa',
    matriculadoEm: new Date(),
    encerradoEm: null,
  };
}

function criarSubmissaoRow(overrides: Partial<SubmissaoRow> = {}): SubmissaoRow {
  const agora = new Date();
  return {
    id: SUBMISSAO_ID,
    atividadeId: ATIVIDADE_ID,
    alunoId: ALUNO_ID,
    textoResposta: 'Resposta inicial do aluno',
    status: 'enviada',
    feedbackProfessor: null,
    recebidoPorId: null,
    recebidoEm: null,
    enviadoEm: agora,
    updatedAt: agora,
    ...overrides,
  };
}

function criarAnexoRow(overrides: Partial<AnexoRow> = {}): AnexoRow {
  return {
    id: ANEXO_ID,
    submissaoId: SUBMISSAO_ID,
    nomeOriginal: 'trabalho.pdf',
    storageKey: 'turmas/1/submissoes/3/trabalho.pdf',
    mimeType: 'application/pdf',
    tamanhoBytes: 2048,
    enviadoPorId: ALUNO_ID,
    createdAt: new Date(),
    ...overrides,
  };
}

describe('modules/submissoes/service', () => {
  describe('enviarOuEditarSubmissao', () => {
    it('bloqueia aluno não matriculado na turma com ForbiddenError', async () => {
      const aluno = criarAtor({ id: ALUNO_ID, role: 'aluno' });
      vi.mocked(buscarAtividadePorId).mockResolvedValue(criarAtividadeRow());
      vi.mocked(buscarMatriculaAtiva).mockResolvedValue(null);

      await expect(
        enviarOuEditarSubmissao(aluno, {
          atividadeId: ATIVIDADE_ID,
          textoResposta: 'Minha entrega',
        })
      ).rejects.toThrow(ForbiddenError);

      expect(inserirSubmissao).not.toHaveBeenCalled();
    });

    it('cria nova submissão quando atividade está aberta e aluno está matriculado', async () => {
      const aluno = criarAtor({ id: ALUNO_ID, role: 'aluno' });
      const criada = criarSubmissaoRow({ textoResposta: 'Minha entrega' });

      vi.mocked(buscarAtividadePorId).mockResolvedValue(criarAtividadeRow());
      vi.mocked(buscarMatriculaAtiva).mockResolvedValue(criarMatriculaRow());
      vi.mocked(buscarSubmissaoPorAtividadeEAluno).mockResolvedValue(null);
      vi.mocked(inserirSubmissao).mockResolvedValue(criada);

      const resultado = await enviarOuEditarSubmissao(aluno, {
        atividadeId: ATIVIDADE_ID,
        textoResposta: 'Minha entrega',
      });

      expect(resultado).toEqual(criada);
      expect(inserirSubmissao).toHaveBeenCalledWith({
        atividadeId: ATIVIDADE_ID,
        alunoId: ALUNO_ID,
        textoResposta: 'Minha entrega',
      });
    });

    it('permite editar submissão existente quando status é enviada', async () => {
      const aluno = criarAtor({ id: ALUNO_ID, role: 'aluno' });
      const existente = criarSubmissaoRow({ status: 'enviada' });
      const atualizada = criarSubmissaoRow({ textoResposta: 'Texto revisado' });

      vi.mocked(buscarAtividadePorId).mockResolvedValue(criarAtividadeRow());
      vi.mocked(buscarMatriculaAtiva).mockResolvedValue(criarMatriculaRow());
      vi.mocked(buscarSubmissaoPorAtividadeEAluno).mockResolvedValue(existente);
      vi.mocked(atualizarTextoSubmissao).mockResolvedValue(atualizada);

      const resultado = await enviarOuEditarSubmissao(aluno, {
        atividadeId: ATIVIDADE_ID,
        textoResposta: 'Texto revisado',
      });

      expect(resultado).toEqual(atualizada);
      expect(atualizarTextoSubmissao).toHaveBeenCalledWith(SUBMISSAO_ID, 'Texto revisado');
    });

    it('bloqueia edição quando status é recebida com ForbiddenError', async () => {
      const aluno = criarAtor({ id: ALUNO_ID, role: 'aluno' });
      const recebida = criarSubmissaoRow({
        status: 'recebida',
        recebidoPorId: PROF_ID,
        recebidoEm: new Date(),
      });

      vi.mocked(buscarAtividadePorId).mockResolvedValue(criarAtividadeRow());
      vi.mocked(buscarMatriculaAtiva).mockResolvedValue(criarMatriculaRow());
      vi.mocked(buscarSubmissaoPorAtividadeEAluno).mockResolvedValue(recebida);

      await expect(
        enviarOuEditarSubmissao(aluno, {
          atividadeId: ATIVIDADE_ID,
          textoResposta: 'Tentativa de alteração após recebimento',
        })
      ).rejects.toThrow(ForbiddenError);

      expect(atualizarTextoSubmissao).not.toHaveBeenCalled();
    });

    it('permite reenvio quando status é ajustes_solicitados mesmo com prazo vencido e permiteAtraso = false', async () => {
      const aluno = criarAtor({ id: ALUNO_ID, role: 'aluno' });
      const atividadeVencida = criarAtividadeRow({
        dataLimite: new Date(Date.now() - 86_400_000),
        permiteAtraso: false,
        status: 'publicada',
      });
      const emAjustes = criarSubmissaoRow({ status: 'ajustes_solicitados' });
      const reenviada = criarSubmissaoRow({
        status: 'enviada',
        textoResposta: 'Entrega corrigida conforme feedback',
      });

      vi.mocked(buscarAtividadePorId).mockResolvedValue(atividadeVencida);
      vi.mocked(buscarMatriculaAtiva).mockResolvedValue(criarMatriculaRow());
      vi.mocked(buscarSubmissaoPorAtividadeEAluno).mockResolvedValue(emAjustes);
      vi.mocked(atualizarTextoSubmissao).mockResolvedValue(reenviada);

      const resultado = await enviarOuEditarSubmissao(aluno, {
        atividadeId: ATIVIDADE_ID,
        textoResposta: 'Entrega corrigida conforme feedback',
      });

      expect(resultado).toEqual(reenviada);
      expect(atualizarTextoSubmissao).toHaveBeenCalledWith(
        SUBMISSAO_ID,
        'Entrega corrigida conforme feedback'
      );
    });

    it('bloqueia reenvio em ajustes_solicitados quando atividade está encerrada ou em rascunho com ForbiddenError', async () => {
      const aluno = criarAtor({ id: ALUNO_ID, role: 'aluno' });
      const emAjustes = criarSubmissaoRow({ status: 'ajustes_solicitados' });

      vi.mocked(buscarMatriculaAtiva).mockResolvedValue(criarMatriculaRow());
      vi.mocked(buscarSubmissaoPorAtividadeEAluno).mockResolvedValue(emAjustes);

      vi.mocked(buscarAtividadePorId).mockResolvedValueOnce(
        criarAtividadeRow({ status: 'encerrada' })
      );
      await expect(
        enviarOuEditarSubmissao(aluno, {
          atividadeId: ATIVIDADE_ID,
          textoResposta: 'Tentativa em atividade encerrada',
        })
      ).rejects.toThrow(ForbiddenError);

      vi.mocked(buscarAtividadePorId).mockResolvedValueOnce(
        criarAtividadeRow({ status: 'rascunho' })
      );
      await expect(
        enviarOuEditarSubmissao(aluno, {
          atividadeId: ATIVIDADE_ID,
          textoResposta: 'Tentativa em atividade rascunho',
        })
      ).rejects.toThrow(ForbiddenError);

      expect(atualizarTextoSubmissao).not.toHaveBeenCalled();
    });
  });

  describe('revisarSubmissao', () => {
    it('exige acesso docente à turma (bloqueia professor sem vínculo com ForbiddenError)', async () => {
      const professorExterno = criarAtor({ id: PROF_EXTERNO_ID, role: 'professor' });

      vi.mocked(buscarSubmissaoPorId).mockResolvedValue(criarSubmissaoRow());
      vi.mocked(buscarAtividadePorId).mockResolvedValue(criarAtividadeRow());
      vi.mocked(buscarTurmaPorId).mockResolvedValue(criarTurmaRow());
      vi.mocked(possuiVinculoDocenteAtivo).mockResolvedValue(false);

      await expect(
        revisarSubmissao(professorExterno, {
          submissaoId: SUBMISSAO_ID,
          status: 'recebida',
        })
      ).rejects.toThrow(ForbiddenError);

      expect(atualizarRevisaoSubmissao).not.toHaveBeenCalled();
      expect(registrarAuditoria).not.toHaveBeenCalled();
    });

    it('preenche recebidoPorId e recebidoEm ao marcar como recebida ou aprovada e grava auditoria', async () => {
      const docente = criarAtor({ id: PROF_ID, role: 'professor' });
      const submissaoEnviada = criarSubmissaoRow({
        status: 'enviada',
        recebidoPorId: null,
        recebidoEm: null,
      });

      vi.mocked(buscarSubmissaoPorId).mockResolvedValue(submissaoEnviada);
      vi.mocked(buscarAtividadePorId).mockResolvedValue(criarAtividadeRow());
      vi.mocked(buscarTurmaPorId).mockResolvedValue(criarTurmaRow());
      vi.mocked(atualizarRevisaoSubmissao).mockResolvedValue(
        criarSubmissaoRow({
          status: 'recebida',
          recebidoPorId: PROF_ID,
          recebidoEm: new Date(),
        })
      );

      await revisarSubmissao(docente, {
        submissaoId: SUBMISSAO_ID,
        status: 'recebida',
        feedbackProfessor: 'Recebido com sucesso.',
      });

      expect(atualizarRevisaoSubmissao).toHaveBeenCalledWith(SUBMISSAO_ID, {
        status: 'recebida',
        feedbackProfessor: 'Recebido com sucesso.',
        recebidoPorId: PROF_ID,
        recebidoEm: expect.any(Date),
      });
      expect(registrarAuditoria).toHaveBeenCalledWith({
        atorId: PROF_ID,
        acao: 'submissao.recebida',
        entidade: 'submissoes',
        entidadeId: SUBMISSAO_ID,
        metadados: { atividadeId: ATIVIDADE_ID, alunoId: ALUNO_ID, status: 'recebida' },
      });

      vi.mocked(atualizarRevisaoSubmissao).mockClear();
      vi.mocked(registrarAuditoria).mockClear();

      await revisarSubmissao(docente, {
        submissaoId: SUBMISSAO_ID,
        status: 'aprovada',
      });

      expect(atualizarRevisaoSubmissao).toHaveBeenCalledWith(SUBMISSAO_ID, {
        status: 'aprovada',
        feedbackProfessor: null,
        recebidoPorId: PROF_ID,
        recebidoEm: expect.any(Date),
      });
      expect(registrarAuditoria).toHaveBeenCalledWith(
        expect.objectContaining({ acao: 'submissao.aprovada' })
      );
    });

    it('limpa recebidoPorId e recebidoEm ao mudar para ajustes_solicitados e grava auditoria', async () => {
      const docente = criarAtor({ id: PROF_ID, role: 'professor' });
      const submissaoRecebida = criarSubmissaoRow({
        status: 'recebida',
        recebidoPorId: PROF_ID,
        recebidoEm: new Date('2026-10-01T12:00:00.000Z'),
      });
      const destravada = criarSubmissaoRow({
        status: 'ajustes_solicitados',
        feedbackProfessor: 'Corrigir bibliografia.',
        recebidoPorId: null,
        recebidoEm: null,
      });

      vi.mocked(buscarSubmissaoPorId).mockResolvedValue(submissaoRecebida);
      vi.mocked(buscarAtividadePorId).mockResolvedValue(criarAtividadeRow());
      vi.mocked(buscarTurmaPorId).mockResolvedValue(criarTurmaRow());
      vi.mocked(atualizarRevisaoSubmissao).mockResolvedValue(destravada);

      const resultado = await revisarSubmissao(docente, {
        submissaoId: SUBMISSAO_ID,
        status: 'ajustes_solicitados',
        feedbackProfessor: 'Corrigir bibliografia.',
      });

      expect(resultado).toEqual(destravada);
      expect(atualizarRevisaoSubmissao).toHaveBeenCalledWith(SUBMISSAO_ID, {
        status: 'ajustes_solicitados',
        feedbackProfessor: 'Corrigir bibliografia.',
        recebidoPorId: null,
        recebidoEm: null,
      });
      expect(registrarAuditoria).toHaveBeenCalledWith({
        atorId: PROF_ID,
        acao: 'submissao.ajustes_solicitados',
        entidade: 'submissoes',
        entidadeId: SUBMISSAO_ID,
        metadados: {
          atividadeId: ATIVIDADE_ID,
          alunoId: ALUNO_ID,
          status: 'ajustes_solicitados',
        },
      });
    });
  });

  describe('solicitarUploadAnexo', () => {
    const payloadUploadValido = {
      submissaoId: SUBMISSAO_ID,
      nomeOriginal: 'Relatório Final.pdf',
      mimeType: 'application/pdf',
      tamanhoBytes: 4096,
    };

    it('exige autenticação e permissão de aluno (RBAC)', async () => {
      const professor = criarAtor({ id: PROF_ID, role: 'professor' });

      await expect(solicitarUploadAnexo(null, payloadUploadValido)).rejects.toThrow(
        UnauthorizedError
      );
      await expect(solicitarUploadAnexo(professor, payloadUploadValido)).rejects.toThrow(
        ForbiddenError
      );
      expect(criarUrlUploadAssinada).not.toHaveBeenCalled();
    });

    it('rejeita MIME não permitido ou tamanho inválido com ValidationError', async () => {
      const aluno = criarAtor({ id: ALUNO_ID, role: 'aluno' });

      await expect(
        solicitarUploadAnexo(aluno, {
          ...payloadUploadValido,
          mimeType: 'application/x-msdownload',
        })
      ).rejects.toThrow(ValidationError);

      await expect(
        solicitarUploadAnexo(aluno, {
          ...payloadUploadValido,
          tamanhoBytes: 25 * 1024 * 1024 + 1,
        })
      ).rejects.toThrow(ValidationError);

      await expect(
        solicitarUploadAnexo(aluno, {
          ...payloadUploadValido,
          tamanhoBytes: 0,
        })
      ).rejects.toThrow(ValidationError);

      expect(buscarSubmissaoPorId).not.toHaveBeenCalled();
      expect(criarUrlUploadAssinada).not.toHaveBeenCalled();
    });

    it('bloqueia quando submissão pertence a outro aluno com ForbiddenError', async () => {
      const outroAluno = criarAtor({ id: OUTRO_ALUNO_ID, role: 'aluno' });
      vi.mocked(buscarSubmissaoPorId).mockResolvedValue(
        criarSubmissaoRow({ alunoId: ALUNO_ID, status: 'enviada' })
      );

      await expect(solicitarUploadAnexo(outroAluno, payloadUploadValido)).rejects.toThrow(
        ForbiddenError
      );
      expect(criarUrlUploadAssinada).not.toHaveBeenCalled();
    });

    it('bloqueia quando submissão já está recebida com ForbiddenError', async () => {
      const aluno = criarAtor({ id: ALUNO_ID, role: 'aluno' });
      vi.mocked(buscarSubmissaoPorId).mockResolvedValue(
        criarSubmissaoRow({ alunoId: ALUNO_ID, status: 'recebida' })
      );

      await expect(solicitarUploadAnexo(aluno, payloadUploadValido)).rejects.toThrow(
        ForbiddenError
      );
      expect(criarUrlUploadAssinada).not.toHaveBeenCalled();
    });

    it('bloqueia quando atividade está encerrada mesmo com submissão em ajustes_solicitados', async () => {
      const aluno = criarAtor({ id: ALUNO_ID, role: 'aluno' });
      vi.mocked(buscarSubmissaoPorId).mockResolvedValue(
        criarSubmissaoRow({ alunoId: ALUNO_ID, status: 'ajustes_solicitados' })
      );
      vi.mocked(buscarAtividadePorId).mockResolvedValue(
        criarAtividadeRow({ status: 'encerrada' })
      );

      await expect(solicitarUploadAnexo(aluno, payloadUploadValido)).rejects.toThrow(
        ForbiddenError
      );
      expect(criarUrlUploadAssinada).not.toHaveBeenCalled();
    });

    it('gera storageKey no escopo da turma/atividade/aluno e retorna URL assinada no caminho feliz', async () => {
      const aluno = criarAtor({ id: ALUNO_ID, role: 'aluno' });
      const prefixoEsperado = `turmas/${TURMA_ID}/atividades/${ATIVIDADE_ID}/alunos/${ALUNO_ID}/`;

      vi.mocked(buscarSubmissaoPorId).mockResolvedValue(
        criarSubmissaoRow({ alunoId: ALUNO_ID, status: 'enviada' })
      );
      vi.mocked(buscarAtividadePorId).mockResolvedValue(criarAtividadeRow());
      vi.mocked(criarUrlUploadAssinada).mockImplementation(async (storageKey) => ({
        storageKey,
        signedUrl: `https://storage.local/upload/${storageKey}`,
        token: 'upload-token-123',
      }));

      const resultado = await solicitarUploadAnexo(aluno, payloadUploadValido);

      expect(criarUrlUploadAssinada).toHaveBeenCalledTimes(1);
      const chaveGerada = vi.mocked(criarUrlUploadAssinada).mock.calls[0]?.[0];
      expect(chaveGerada).toBeDefined();
      expect(chaveGerada?.startsWith(prefixoEsperado)).toBe(true);
      expect(chaveGerada?.endsWith('-Relatorio_Final.pdf')).toBe(true);
      expect(resultado).toEqual({
        storageKey: chaveGerada,
        signedUrl: `https://storage.local/upload/${chaveGerada}`,
        token: 'upload-token-123',
      });
    });
  });

  describe('registrarAnexoNaSubmissao e removerAnexoDaSubmissao', () => {
    const STORAGE_KEY_VALIDA = `turmas/${TURMA_ID}/atividades/${ATIVIDADE_ID}/alunos/${ALUNO_ID}/uuid-trabalho.pdf`;

    const payloadAnexoValido = {
      submissaoId: SUBMISSAO_ID,
      nomeOriginal: 'trabalho.pdf',
      storageKey: STORAGE_KEY_VALIDA,
      mimeType: 'application/pdf',
      tamanhoBytes: 2048,
    };

    it('lança NotFoundError em registrarAnexoNaSubmissao quando submissão não existe', async () => {
      const aluno = criarAtor({ id: ALUNO_ID, role: 'aluno' });
      vi.mocked(buscarSubmissaoPorId).mockResolvedValue(null);

      await expect(registrarAnexoNaSubmissao(aluno, payloadAnexoValido)).rejects.toThrow(
        NotFoundError
      );
      expect(inserirAnexo).not.toHaveBeenCalled();
    });

    it('lança ForbiddenError em registrarAnexoNaSubmissao quando submissão pertence a outro aluno', async () => {
      const outroAluno = criarAtor({ id: OUTRO_ALUNO_ID, role: 'aluno' });
      vi.mocked(buscarSubmissaoPorId).mockResolvedValue(
        criarSubmissaoRow({ alunoId: ALUNO_ID, status: 'enviada' })
      );

      await expect(registrarAnexoNaSubmissao(outroAluno, payloadAnexoValido)).rejects.toThrow(
        ForbiddenError
      );
      expect(inserirAnexo).not.toHaveBeenCalled();
    });

    it('bloqueia registrarAnexoNaSubmissao quando submissão já está recebida', async () => {
      const aluno = criarAtor({ id: ALUNO_ID, role: 'aluno' });
      vi.mocked(buscarSubmissaoPorId).mockResolvedValue(
        criarSubmissaoRow({ alunoId: ALUNO_ID, status: 'recebida' })
      );

      await expect(registrarAnexoNaSubmissao(aluno, payloadAnexoValido)).rejects.toThrow(
        ForbiddenError
      );
      expect(inserirAnexo).not.toHaveBeenCalled();
    });

    it('rejeita storageKey fora do prefixo da turma/atividade/aluno com ForbiddenError', async () => {
      const aluno = criarAtor({ id: ALUNO_ID, role: 'aluno' });
      vi.mocked(buscarSubmissaoPorId).mockResolvedValue(
        criarSubmissaoRow({ alunoId: ALUNO_ID, status: 'enviada' })
      );
      vi.mocked(buscarAtividadePorId).mockResolvedValue(criarAtividadeRow());

      await expect(
        registrarAnexoNaSubmissao(aluno, {
          ...payloadAnexoValido,
          storageKey: `turmas/${TURMA_ID}/atividades/${ATIVIDADE_ID}/alunos/${OUTRO_ALUNO_ID}/trabalho.pdf`,
        })
      ).rejects.toThrow(ForbiddenError);

      expect(inserirAnexo).not.toHaveBeenCalled();
    });

    it('rejeita storageKey contendo path traversal (..) com ForbiddenError', async () => {
      const aluno = criarAtor({ id: ALUNO_ID, role: 'aluno' });
      vi.mocked(buscarSubmissaoPorId).mockResolvedValue(
        criarSubmissaoRow({ alunoId: ALUNO_ID, status: 'enviada' })
      );
      vi.mocked(buscarAtividadePorId).mockResolvedValue(criarAtividadeRow());

      await expect(
        registrarAnexoNaSubmissao(aluno, {
          ...payloadAnexoValido,
          storageKey: `turmas/${TURMA_ID}/atividades/${ATIVIDADE_ID}/alunos/${ALUNO_ID}/../${OUTRO_ALUNO_ID}/trabalho.pdf`,
        })
      ).rejects.toThrow(ForbiddenError);

      expect(inserirAnexo).not.toHaveBeenCalled();
    });

    it('permite registrarAnexoNaSubmissao para o próprio aluno normalizando mimeType para minúscula', async () => {
      const aluno = criarAtor({ id: ALUNO_ID, role: 'aluno' });
      const anexoCriado = criarAnexoRow({ storageKey: STORAGE_KEY_VALIDA });

      vi.mocked(buscarSubmissaoPorId).mockResolvedValue(
        criarSubmissaoRow({ alunoId: ALUNO_ID, status: 'enviada' })
      );
      vi.mocked(buscarAtividadePorId).mockResolvedValue(criarAtividadeRow());
      vi.mocked(inserirAnexo).mockResolvedValue(anexoCriado);

      const resultado = await registrarAnexoNaSubmissao(aluno, {
        ...payloadAnexoValido,
        mimeType: 'APPLICATION/PDF',
      });

      expect(resultado).toEqual(anexoCriado);
      expect(inserirAnexo).toHaveBeenCalledWith({
        ...payloadAnexoValido,
        mimeType: 'application/pdf',
        enviadoPorId: ALUNO_ID,
      });
    });

    it('bloqueia removerAnexoDaSubmissao quando submissão pertence a outro aluno', async () => {
      const outroAluno = criarAtor({ id: OUTRO_ALUNO_ID, role: 'aluno' });
      vi.mocked(buscarAnexoPorId).mockResolvedValue(criarAnexoRow());
      vi.mocked(buscarSubmissaoPorId).mockResolvedValue(
        criarSubmissaoRow({ alunoId: ALUNO_ID, status: 'enviada' })
      );

      await expect(removerAnexoDaSubmissao(outroAluno, ANEXO_ID)).rejects.toThrow(ForbiddenError);
      expect(removerArquivoStorage).not.toHaveBeenCalled();
      expect(deletarAnexoDb).not.toHaveBeenCalled();
    });

    it('bloqueia removerAnexoDaSubmissao quando submissão já está recebida', async () => {
      const aluno = criarAtor({ id: ALUNO_ID, role: 'aluno' });
      vi.mocked(buscarAnexoPorId).mockResolvedValue(criarAnexoRow());
      vi.mocked(buscarSubmissaoPorId).mockResolvedValue(
        criarSubmissaoRow({ alunoId: ALUNO_ID, status: 'recebida' })
      );

      await expect(removerAnexoDaSubmissao(aluno, ANEXO_ID)).rejects.toThrow(ForbiddenError);
      expect(removerArquivoStorage).not.toHaveBeenCalled();
      expect(deletarAnexoDb).not.toHaveBeenCalled();
    });

    it('remove do storage antes de deletar do banco quando status é editável', async () => {
      const aluno = criarAtor({ id: ALUNO_ID, role: 'aluno' });
      const anexoRemovido = criarAnexoRow({ storageKey: STORAGE_KEY_VALIDA });
      const ordemChamadas: string[] = [];

      vi.mocked(buscarAnexoPorId).mockResolvedValue(anexoRemovido);
      vi.mocked(buscarSubmissaoPorId).mockResolvedValue(
        criarSubmissaoRow({ alunoId: ALUNO_ID, status: 'ajustes_solicitados' })
      );
      vi.mocked(removerArquivoStorage).mockImplementation(async () => {
        ordemChamadas.push('storage');
      });
      vi.mocked(deletarAnexoDb).mockImplementation(async () => {
        ordemChamadas.push('db');
        return anexoRemovido;
      });

      const resultado = await removerAnexoDaSubmissao(aluno, ANEXO_ID);

      expect(resultado).toEqual(anexoRemovido);
      expect(removerArquivoStorage).toHaveBeenCalledWith(STORAGE_KEY_VALIDA);
      expect(deletarAnexoDb).toHaveBeenCalledWith(ANEXO_ID);
      expect(ordemChamadas).toEqual(['storage', 'db']);
    });

    it('não chama deletarAnexoDb quando removerArquivoStorage falha', async () => {
      const aluno = criarAtor({ id: ALUNO_ID, role: 'aluno' });
      const anexo = criarAnexoRow({ storageKey: STORAGE_KEY_VALIDA });

      vi.mocked(buscarAnexoPorId).mockResolvedValue(anexo);
      vi.mocked(buscarSubmissaoPorId).mockResolvedValue(
        criarSubmissaoRow({ alunoId: ALUNO_ID, status: 'enviada' })
      );
      vi.mocked(removerArquivoStorage).mockRejectedValue(
        new DomainError('Falha ao remover arquivo do storage', 'STORAGE_ERROR', 502)
      );

      await expect(removerAnexoDaSubmissao(aluno, ANEXO_ID)).rejects.toThrow(DomainError);
      expect(removerArquivoStorage).toHaveBeenCalledWith(STORAGE_KEY_VALIDA);
      expect(deletarAnexoDb).not.toHaveBeenCalled();
    });
  });

  describe('obterUrlDownloadAnexo', () => {
    it('autoriza leitura e retorna metadados com downloadUrl assinada', async () => {
      const aluno = criarAtor({ id: ALUNO_ID, role: 'aluno' });
      const storageKey = `turmas/${TURMA_ID}/atividades/${ATIVIDADE_ID}/alunos/${ALUNO_ID}/trabalho.pdf`;
      const anexo = criarAnexoRow({
        id: ANEXO_ID,
        nomeOriginal: 'trabalho.pdf',
        mimeType: 'application/pdf',
        tamanhoBytes: 2048,
        storageKey,
      });

      vi.mocked(buscarAnexoPorId).mockResolvedValue(anexo);
      vi.mocked(buscarSubmissaoPorId).mockResolvedValue(criarSubmissaoRow({ alunoId: ALUNO_ID }));
      vi.mocked(criarUrlDownloadAssinada).mockResolvedValue(
        'https://storage.local/signed-download-url'
      );

      const resultado = await obterUrlDownloadAnexo(aluno, ANEXO_ID);

      expect(criarUrlDownloadAssinada).toHaveBeenCalledWith(storageKey);
      expect(resultado).toEqual({
        anexoId: ANEXO_ID,
        nomeOriginal: 'trabalho.pdf',
        mimeType: 'application/pdf',
        tamanhoBytes: 2048,
        downloadUrl: 'https://storage.local/signed-download-url',
      });
    });

    it('propaga ForbiddenError quando ator não tem permissão de leitura e não chama o storage', async () => {
      const outroAluno = criarAtor({ id: OUTRO_ALUNO_ID, role: 'aluno' });

      vi.mocked(buscarAnexoPorId).mockResolvedValue(criarAnexoRow());
      vi.mocked(buscarSubmissaoPorId).mockResolvedValue(criarSubmissaoRow({ alunoId: ALUNO_ID }));

      await expect(obterUrlDownloadAnexo(outroAluno, ANEXO_ID)).rejects.toThrow(ForbiddenError);
      expect(criarUrlDownloadAssinada).not.toHaveBeenCalled();
    });
  });

  describe('exigirAcessoLeituraAnexo', () => {
    it('permite que o aluno autor acesse o próprio anexo', async () => {
      const aluno = criarAtor({ id: ALUNO_ID, role: 'aluno' });
      const anexo = criarAnexoRow();

      vi.mocked(buscarAnexoPorId).mockResolvedValue(anexo);
      vi.mocked(buscarSubmissaoPorId).mockResolvedValue(criarSubmissaoRow({ alunoId: ALUNO_ID }));

      const resultado = await exigirAcessoLeituraAnexo(aluno, ANEXO_ID);

      expect(resultado).toEqual(anexo);
    });

    it('bloqueia outro aluno tentando acessar anexo de terceiro com ForbiddenError', async () => {
      const outroAluno = criarAtor({ id: OUTRO_ALUNO_ID, role: 'aluno' });

      vi.mocked(buscarAnexoPorId).mockResolvedValue(criarAnexoRow());
      vi.mocked(buscarSubmissaoPorId).mockResolvedValue(criarSubmissaoRow({ alunoId: ALUNO_ID }));

      await expect(exigirAcessoLeituraAnexo(outroAluno, ANEXO_ID)).rejects.toThrow(ForbiddenError);
    });

    it('permite acesso ao docente titular e ao admin da turma', async () => {
      const docente = criarAtor({ id: PROF_ID, role: 'professor' });
      const admin = criarAtor({ id: ADMIN_ID, role: 'admin' });
      const anexo = criarAnexoRow();

      vi.mocked(buscarAnexoPorId).mockResolvedValue(anexo);
      vi.mocked(buscarSubmissaoPorId).mockResolvedValue(criarSubmissaoRow());
      vi.mocked(buscarAtividadePorId).mockResolvedValue(criarAtividadeRow());
      vi.mocked(buscarTurmaPorId).mockResolvedValue(criarTurmaRow());

      expect(await exigirAcessoLeituraAnexo(docente, ANEXO_ID)).toEqual(anexo);
      expect(await exigirAcessoLeituraAnexo(admin, ANEXO_ID)).toEqual(anexo);
    });

    it('bloqueia professor sem vínculo na turma com ForbiddenError', async () => {
      const professorExterno = criarAtor({ id: PROF_EXTERNO_ID, role: 'professor' });

      vi.mocked(buscarAnexoPorId).mockResolvedValue(criarAnexoRow());
      vi.mocked(buscarSubmissaoPorId).mockResolvedValue(criarSubmissaoRow());
      vi.mocked(buscarAtividadePorId).mockResolvedValue(criarAtividadeRow());
      vi.mocked(buscarTurmaPorId).mockResolvedValue(criarTurmaRow());
      vi.mocked(possuiVinculoDocenteAtivo).mockResolvedValue(false);

      await expect(exigirAcessoLeituraAnexo(professorExterno, ANEXO_ID)).rejects.toThrow(
        ForbiddenError
      );
    });
  });

  describe('listarSubmissoesPorAtividade', () => {
    it('agrega anexos em lote por submissão e retorna lista vazia quando a submissão não possui anexos', async () => {
      const docente = criarAtor({ id: PROF_ID, role: 'professor' });
      const OUTRA_SUBMISSAO_ID = '33333333-3333-4333-8333-333333333334';
      const agora = new Date();

      const sub1 = {
        ...criarSubmissaoRow({ id: SUBMISSAO_ID, alunoId: ALUNO_ID }),
        alunoNome: 'Aluno Um',
      };
      const sub2 = {
        ...criarSubmissaoRow({ id: OUTRA_SUBMISSAO_ID, alunoId: OUTRO_ALUNO_ID }),
        alunoNome: 'Aluno Dois',
      };

      const anexoSub1 = {
        id: ANEXO_ID,
        submissaoId: SUBMISSAO_ID,
        nomeOriginal: 'relatorio.pdf',
        mimeType: 'application/pdf',
        tamanhoBytes: 4096,
        createdAt: agora,
      };

      vi.mocked(buscarAtividadePorId).mockResolvedValue(criarAtividadeRow());
      vi.mocked(buscarTurmaPorId).mockResolvedValue(criarTurmaRow());
      vi.mocked(listarSubmissoesDaAtividade).mockResolvedValue([sub1, sub2]);
      vi.mocked(listarAnexosPorSubmissoes).mockResolvedValue([anexoSub1]);

      const resultado = await listarSubmissoesPorAtividade(docente, ATIVIDADE_ID);

      expect(listarAnexosPorSubmissoes).toHaveBeenCalledTimes(1);
      expect(listarAnexosPorSubmissoes).toHaveBeenCalledWith([
        SUBMISSAO_ID,
        OUTRA_SUBMISSAO_ID,
      ]);
      expect(resultado).toEqual([
        { ...sub1, anexos: [anexoSub1] },
        { ...sub2, anexos: [] },
      ]);
    });

    it('não consulta anexos quando a atividade ainda não possui submissões', async () => {
      const docente = criarAtor({ id: PROF_ID, role: 'professor' });

      vi.mocked(listarAnexosPorSubmissoes).mockClear();
      vi.mocked(buscarAtividadePorId).mockResolvedValue(criarAtividadeRow());
      vi.mocked(buscarTurmaPorId).mockResolvedValue(criarTurmaRow());
      vi.mocked(listarSubmissoesDaAtividade).mockResolvedValue([]);

      const resultado = await listarSubmissoesPorAtividade(docente, ATIVIDADE_ID);

      expect(resultado).toEqual([]);
      expect(listarAnexosPorSubmissoes).not.toHaveBeenCalled();
    });
  });
});
