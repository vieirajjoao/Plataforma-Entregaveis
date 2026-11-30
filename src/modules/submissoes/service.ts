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
  listarAnexosPorSubmissoes,
  listarSubmissoesDaAtividade,
} from './repository';
import {
  registrarAnexoSchema,
  revisarSubmissaoSchema,
  salvarSubmissaoSchema,
  solicitarUploadAnexoSchema
} from './schema';
import {
  construirChaveStorage,
  criarUrlDownloadAssinada,
  criarUrlUploadAssinada,
  removerArquivoStorage,
  validarMetadadosArquivo,
} from '@/src/core/storage';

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
  const listaSubmissoes = await listarSubmissoesDaAtividade(atividadeId);

  if (listaSubmissoes.length === 0) {
    return [];
  }

  const todosAnexos = await listarAnexosPorSubmissoes(
    listaSubmissoes.map((submissao) => submissao.id)
  );

  const anexosPorSubmissao = new Map<string, typeof todosAnexos>();
  for (const anexo of todosAnexos) {
    const lista = anexosPorSubmissao.get(anexo.submissaoId);
    if (lista) {
      lista.push(anexo);
    } else {
      anexosPorSubmissao.set(anexo.submissaoId, [anexo]);
    }
  }

  return listaSubmissoes.map((submissao) => ({
    ...submissao,
    anexos: anexosPorSubmissao.get(submissao.id) ?? [],
  }));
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
export async function solicitarUploadAnexo(actor: SessionActor | null, payload: unknown) {
  const aluno = exigirPermissao(actor, 'submissao:create_own');

  const parsed = solicitarUploadAnexoSchema.safeParse(payload);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Dados do arquivo inválidos.');
  }

  const { submissaoId, nomeOriginal, mimeType, tamanhoBytes } = parsed.data;
  validarMetadadosArquivo({ nomeOriginal, mimeType, tamanhoBytes });

  const submissao = await buscarSubmissaoPorId(submissaoId);
  if (!submissao) {
    throw new NotFoundError('Submissão não encontrada.');
  }

  if (submissao.alunoId !== aluno.id) {
    throw new ForbiddenError('Você não tem permissão para enviar arquivos nesta submissão.');
  }

  exigirSubmissaoEditavelPeloAluno(submissao.status);

  const atividade = await buscarAtividadePorId(submissao.atividadeId);
  if (!atividade) {
    throw new NotFoundError('Atividade associada não encontrada.');
  }

  exigirAtividadeAbertaParaEnvio(atividade, {
    ignorarPrazo: submissao.status === 'ajustes_solicitados',
  });

  const storageKey = construirChaveStorage({
    turmaId: atividade.turmaId,
    atividadeId: atividade.id,
    alunoId: aluno.id,
    nomeOriginal,
  });

  return criarUrlUploadAssinada(storageKey);
}

export async function registrarAnexoNaSubmissao(actor: SessionActor | null, payload: unknown) {
  const aluno = exigirPermissao(actor, 'submissao:create_own');

  const parsed = registrarAnexoSchema.safeParse(payload);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Metadados do anexo inválidos.');
  }

  const { submissaoId, nomeOriginal, storageKey, mimeType, tamanhoBytes } = parsed.data;
  validarMetadadosArquivo({ nomeOriginal, mimeType, tamanhoBytes });

  const submissao = await buscarSubmissaoPorId(submissaoId);
  if (!submissao) {
    throw new NotFoundError('Submissão não encontrada.');
  }

  if (submissao.alunoId !== aluno.id) {
    throw new ForbiddenError('Você não tem permissão para anexar arquivos nesta submissão.');
  }

  exigirSubmissaoEditavelPeloAluno(submissao.status);

  const atividade = await buscarAtividadePorId(submissao.atividadeId);
  if (!atividade) {
    throw new NotFoundError('Atividade associada não encontrada.');
  }

  // Impede que um aluno registre no banco uma storageKey pertencente a outra turma/aluno.
  const prefixoEsperado = `turmas/${atividade.turmaId}/atividades/${atividade.id}/alunos/${aluno.id}/`;
  if (!storageKey.startsWith(prefixoEsperado) || storageKey.includes('..')) {
    throw new ForbiddenError('Chave de armazenamento fora do escopo autorizado para esta submissão.');
  }

  return inserirAnexo({
    submissaoId,
    nomeOriginal,
    storageKey,
    mimeType: mimeType.toLowerCase(),
    tamanhoBytes,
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
  if (!submissao) {
    throw new NotFoundError('Submissão associada não encontrada.');
  }

  if (submissao.alunoId !== aluno.id) {
    throw new ForbiddenError('Você não tem permissão para remover este anexo.');
  }

  exigirSubmissaoEditavelPeloAluno(submissao.status);

  // Remove do Storage antes do banco: se o provedor falhar, o registro permanece para nova tentativa.
  await removerArquivoStorage(anexo.storageKey);
  return deletarAnexoDb(anexo.id);
}

export async function obterUrlDownloadAnexo(actor: SessionActor | null, anexoId: string) {
  const anexo = await exigirAcessoLeituraAnexo(actor, anexoId);
  const downloadUrl = await criarUrlDownloadAssinada(anexo.storageKey);

  return {
    anexoId: anexo.id,
    nomeOriginal: anexo.nomeOriginal,
    mimeType: anexo.mimeType,
    tamanhoBytes: anexo.tamanhoBytes,
    downloadUrl,
  };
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