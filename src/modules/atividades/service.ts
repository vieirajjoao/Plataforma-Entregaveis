import {
  exigirAutenticacao,
  exigirPermissao,
  ForbiddenError,
  NotFoundError,
  ValidationError,
  type SessionActor,
} from '@/src/core/auth';
import { registrarAuditoria } from '@/src/modules/auditoria/service';
import { buscarMatriculaAtiva } from '@/src/modules/matriculas/repository';
import { exigirAcessoDocenteTurma } from '@/src/modules/turmas/policy';
import {
  arquivarAtividadeDb,
  atualizarAtividade as atualizarAtividadeDb,
  buscarAtividadePorId,
  inserirAtividade,
  listarAtividadesPorTurma,
} from './repository';
import { atualizarAtividadeSchema, criarAtividadeSchema } from './schema';

export async function criarAtividade(actor: SessionActor | null, payload: unknown) {
  const usuario = exigirPermissao(actor, 'atividade:manage_own');

  const parsed = criarAtividadeSchema.safeParse(payload);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Dados da atividade inválidos.');
  }

  const { turmaId, titulo, descricao, dataLimite, permiteAtraso, status } = parsed.data;
  await exigirAcessoDocenteTurma(usuario, turmaId);

  const atividade = await inserirAtividade({
    turmaId,
    criadoPorId: usuario.id,
    titulo,
    descricao,
    dataLimite: dataLimite ?? null,
    permiteAtraso,
    status,
  });

  await registrarAuditoria({
    atorId: usuario.id,
    acao: 'atividade.criar',
    entidade: 'atividades',
    entidadeId: atividade.id,
    metadados: { turmaId, titulo, status },
  });

  return atividade;
}

export async function atualizarAtividade(actor: SessionActor | null, payload: unknown) {
  const usuario = exigirPermissao(actor, 'atividade:manage_own');

  const parsed = atualizarAtividadeSchema.safeParse(payload);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Dados inválidos.');
  }

  const { atividadeId, ...campos } = parsed.data;
  const existente = await buscarAtividadePorId(atividadeId);
  if (!existente) {
    throw new NotFoundError('Atividade não encontrada.');
  }

  await exigirAcessoDocenteTurma(usuario, existente.turmaId);

  const atualizada = await atualizarAtividadeDb(atividadeId, campos);
  if (!atualizada) {
    throw new NotFoundError('Atividade não encontrada.');
  }

  await registrarAuditoria({
    atorId: usuario.id,
    acao: 'atividade.atualizar',
    entidade: 'atividades',
    entidadeId: atualizada.id,
    metadados: { status: atualizada.status },
  });

  return atualizada;
}

export async function arquivarAtividade(actor: SessionActor | null, atividadeId: string) {
  const usuario = exigirPermissao(actor, 'atividade:manage_own');

  const existente = await buscarAtividadePorId(atividadeId);
  if (!existente) {
    throw new NotFoundError('Atividade não encontrada.');
  }

  await exigirAcessoDocenteTurma(usuario, existente.turmaId);

  const arquivada = await arquivarAtividadeDb(atividadeId);
  if (!arquivada) {
    throw new NotFoundError('Atividade não encontrada.');
  }

  await registrarAuditoria({
    atorId: usuario.id,
    acao: 'atividade.arquivar',
    entidade: 'atividades',
    entidadeId: arquivada.id,
  });

  return arquivada;
}

export async function listarAtividadesDaTurma(actor: SessionActor | null, turmaId: string) {
  const usuario = exigirAutenticacao(actor);

  if (usuario.role === 'aluno') {
    const matricula = await buscarMatriculaAtiva(turmaId, usuario.id);
    if (!matricula) {
      throw new ForbiddenError('Você não está matriculado nesta turma.');
    }
    return listarAtividadesPorTurma(turmaId, true);
  }

  await exigirAcessoDocenteTurma(usuario, turmaId);
  return listarAtividadesPorTurma(turmaId, false);
}