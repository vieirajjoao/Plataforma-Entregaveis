import {
  exigirAutenticacao,
  exigirPermissao,
  ForbiddenError,
  NotFoundError,
  ValidationError,
  type SessionActor,
} from '@/src/core/auth';
import { buscarAtividadePorId } from '@/src/modules/atividades/repository';
import { registrarAuditoria } from '@/src/modules/auditoria/service';
import { buscarMatriculaAtiva } from '@/src/modules/matriculas/repository';
import { exigirAcessoDocenteTurma } from '@/src/modules/turmas/policy';
import {
  exigirAtividadeAbertaParaEnvio,
  exigirSubmissaoEditavelPeloAluno,
} from './policy';
import {
  atualizarRevisaoSubmissao,
  atualizarTextoSubmissao,
  buscarAnexoPorId,
  buscarSubmissaoPorAtividadeEAluno,
  buscarSubmissaoPorId,
  deletarAnexoDb,
  inserirAnexo,
  inserirSubmissao,
  listarAnexosDaSubmissao,
  listarSubmissoesDaAtividade,
} from './repository';
import {
  registrarAnexoSchema,
  revisarSubmissaoSchema,
  salvarSubmissaoSchema,
} from './schema';

export async function enviarOuEditarSubmissao(actor: SessionActor | null, payload: unknown) {
  const aluno = exigirPermissao(actor, 'submissao:create_own');

  const parsed = salvarSubmissaoSchema.safeParse(payload);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Dados da entrega inválidos.');
  }

  const { atividadeId, textoResposta } = parsed.data;
  const atividade = await buscarAtividadePorId(atividadeId);
  if (!atividade) {
    throw new NotFoundError('Atividade não encontrada.');
  }

  const matricula = await buscarMatriculaAtiva(atividade.turmaId, aluno.id);
  if (!matricula) {
    throw new ForbiddenError('Você não está matriculado na turma desta atividade.');
  }

  const existente = await buscarSubmissaoPorAtividadeEAluno(atividadeId, aluno.id);

  if (existente) {
    exigirSubmissaoEditavelPeloAluno(existente.status);
    // Ajustes solicitados permitem reenvio após dataLimite, mas ainda exigem atividade publicada.
    exigirAtividadeAbertaParaEnvio(atividade, {
      ignorarPrazo: existente.status === 'ajustes_solicitados',
    });

    return atualizarTextoSubmissao(existente.id, textoResposta);
  }

  exigirAtividadeAbertaParaEnvio(atividade);

  return inserirSubmissao({
    atividadeId,
    alunoId: aluno.id,
    textoResposta,
  });
}

export async function revisarSubmissao(actor: SessionActor | null, payload: unknown) {
  const docente = exigirPermissao(actor, 'submissao:review_own');

  const parsed = revisarSubmissaoSchema.safeParse(payload);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Dados de revisão inválidos.');
  }

  const { submissaoId, status, feedbackProfessor } = parsed.data;
  const submissao = await buscarSubmissaoPorId(submissaoId);
  if (!submissao) {
    throw new NotFoundError('Submissão não encontrada.');
  }

  const atividade = await buscarAtividadePorId(submissao.atividadeId);
  if (!atividade) {
    throw new NotFoundError('Atividade associada não encontrada.');
  }

  await exigirAcessoDocenteTurma(docente, atividade.turmaId);

  const congelandoEntrega = status === 'recebida' || status === 'aprovada';
  const atualizada = await atualizarRevisaoSubmissao(submissao.id, {
    status,
    feedbackProfessor:
      feedbackProfessor === undefined ? submissao.feedbackProfessor : feedbackProfessor,
    recebidoPorId: congelandoEntrega ? (submissao.recebidoPorId ?? docente.id) : null,
    recebidoEm: congelandoEntrega ? (submissao.recebidoEm ?? new Date()) : null,
  });

  await registrarAuditoria({
    atorId: docente.id,
    acao: `submissao.${status}`,
    entidade: 'submissoes',
    entidadeId: submissao.id,
    metadados: { atividadeId: atividade.id, alunoId: submissao.alunoId, status },
  });

  return atualizada;
}

export async function listarSubmissoesPorAtividade(
  actor: SessionActor | null,
  atividadeId: string
) {
  const docente = exigirPermissao(actor, 'submissao:review_own');
  const atividade = await buscarAtividadePorId(atividadeId);
  if (!atividade) {
    throw new NotFoundError('Atividade não encontrada.');
  }

  await exigirAcessoDocenteTurma(docente, atividade.turmaId);
  return listarSubmissoesDaAtividade(atividadeId);
}

export async function obterMinhaSubmissao(actor: SessionActor | null, atividadeId: string) {
  const aluno = exigirPermissao(actor, 'submissao:read_own');
  const atividade = await buscarAtividadePorId(atividadeId);
  if (!atividade) {
    throw new NotFoundError('Atividade não encontrada.');
  }

  const matricula = await buscarMatriculaAtiva(atividade.turmaId, aluno.id);
  if (!matricula) {
    throw new ForbiddenError('Você não está matriculado nesta turma.');
  }

  const submissao = await buscarSubmissaoPorAtividadeEAluno(atividadeId, aluno.id);
  if (!submissao) {
    return null;
  }

  const anexos = await listarAnexosDaSubmissao(submissao.id);
  return { ...submissao, anexos };
}

export async function registrarAnexoNaSubmissao(actor: SessionActor | null, payload: unknown) {
  const aluno = exigirPermissao(actor, 'submissao:create_own');

  const parsed = registrarAnexoSchema.safeParse(payload);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Metadados do anexo inválidos.');
  }

  const submissao = await buscarSubmissaoPorId(parsed.data.submissaoId);
  if (!submissao) {
    throw new NotFoundError('Submissão não encontrada.');
  }

  if (submissao.alunoId !== aluno.id) {
    throw new ForbiddenError('Você não tem permissão para anexar arquivos nesta submissão.');
  }

  exigirSubmissaoEditavelPeloAluno(submissao.status);

  return inserirAnexo({
    ...parsed.data,
    enviadoPorId: aluno.id,
  });
}

export async function removerAnexoDaSubmissao(actor: SessionActor | null, anexoId: string) {
  const aluno = exigirPermissao(actor, 'submissao:create_own');

  const anexo = await buscarAnexoPorId(anexoId);
  if (!anexo) {
    throw new NotFoundError('Anexo não encontrado.');
  }

  const submissao = await buscarSubmissaoPorId(anexo.submissaoId);
  if (!submissao || submissao.alunoId !== aluno.id) {
    throw new ForbiddenError('Você não tem permissão para remover este anexo.');
  }

  exigirSubmissaoEditavelPeloAluno(submissao.status);
  return deletarAnexoDb(anexo.id);
}

/**
 * Guard de leitura para geração de Signed URLs no Storage privado (Marco 3).
 * Retorna o registro do anexo apenas se o ator for o aluno autor ou um docente/admin da turma.
 */
export async function exigirAcessoLeituraAnexo(actor: SessionActor | null, anexoId: string) {
  const usuario = exigirAutenticacao(actor);

  const anexo = await buscarAnexoPorId(anexoId);
  if (!anexo) {
    throw new NotFoundError('Anexo não encontrado.');
  }

  const submissao = await buscarSubmissaoPorId(anexo.submissaoId);
  if (!submissao) {
    throw new NotFoundError('Submissão associada não encontrada.');
  }

  if (usuario.role === 'aluno') {
    if (submissao.alunoId !== usuario.id) {
      throw new ForbiddenError('Você não tem permissão para acessar este arquivo.');
    }
    return anexo;
  }

  const atividade = await buscarAtividadePorId(submissao.atividadeId);
  if (!atividade) {
    throw new NotFoundError('Atividade associada não encontrada.');
  }

  await exigirAcessoDocenteTurma(usuario, atividade.turmaId);
  return anexo;
}