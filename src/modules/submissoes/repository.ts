import { db, exigirRegistro } from '@/src/core/db';
import { anexos, submissoes, usuarios } from '@/src/core/db/schemas';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';



export async function buscarSubmissaoPorId(submissaoId: string) {
  const [registro] = await db
    .select()
    .from(submissoes)
    .where(eq(submissoes.id, submissaoId))
    .limit(1);

  return registro ?? null;
}

export async function buscarSubmissaoPorAtividadeEAluno(
  atividadeId: string,
  alunoId: string
) {
  const [registro] = await db
    .select()
    .from(submissoes)
    .where(and(eq(submissoes.atividadeId, atividadeId), eq(submissoes.alunoId, alunoId)))
    .limit(1);

  return registro ?? null;
}

export async function inserirSubmissao(dados: {
  atividadeId: string;
  alunoId: string;
  textoResposta: string;
}) {
  const [criada] = await db
    .insert(submissoes)
    .values({
      ...dados,
      status: 'enviada',
    })
    .returning();

  return exigirRegistro(criada);
}

export async function atualizarTextoSubmissao(submissaoId: string, textoResposta: string) {
  const [atualizada] = await db
    .update(submissoes)
    .set({
      textoResposta,
      status: 'enviada',
      updatedAt: new Date(),
    })
    .where(eq(submissoes.id, submissaoId))
    .returning();

  return atualizada ?? null;
}

export async function atualizarRevisaoSubmissao(
  submissaoId: string,
  dados: {
    status: 'recebida' | 'ajustes_solicitados' | 'aprovada';
    feedbackProfessor: string | null;
    recebidoPorId: string | null;
    recebidoEm: Date | null;
  }
) {
  const [atualizada] = await db
    .update(submissoes)
    .set({
      status: dados.status,
      feedbackProfessor: dados.feedbackProfessor,
      recebidoPorId: dados.recebidoPorId,
      recebidoEm: dados.recebidoEm,
      updatedAt: new Date(),
    })
    .where(eq(submissoes.id, submissaoId))
    .returning();

  return atualizada ?? null;
}

export async function listarSubmissoesDaAtividade(atividadeId: string) {
  return db
    .select({
      id: submissoes.id,
      atividadeId: submissoes.atividadeId,
      alunoId: submissoes.alunoId,
      alunoNome: usuarios.nome,
      textoResposta: submissoes.textoResposta,
      status: submissoes.status,
      feedbackProfessor: submissoes.feedbackProfessor,
      recebidoPorId: submissoes.recebidoPorId,
      recebidoEm: submissoes.recebidoEm,
      enviadoEm: submissoes.enviadoEm,
      updatedAt: submissoes.updatedAt,
    })
    .from(submissoes)
    .innerJoin(usuarios, eq(submissoes.alunoId, usuarios.id))
    .where(eq(submissoes.atividadeId, atividadeId))
    .orderBy(desc(submissoes.updatedAt));
}

export async function inserirAnexo(dados: {
  submissaoId: string;
  nomeOriginal: string;
  storageKey: string;
  mimeType: string;
  tamanhoBytes: number;
  enviadoPorId: string;
}) {
  const [anexo] = await db.insert(anexos).values(dados).returning();
  return exigirRegistro(anexo);
}

export async function listarAnexosDaSubmissao(submissaoId: string) {
  return db
    .select()
    .from(anexos)
    .where(eq(anexos.submissaoId, submissaoId))
    .orderBy(asc(anexos.createdAt));
}

export async function listarAnexosPorSubmissoes(submissaoIds: string[]) {
  if (submissaoIds.length === 0) {
    return [];
  }

  return db
    .select({
      id: anexos.id,
      submissaoId: anexos.submissaoId,
      nomeOriginal: anexos.nomeOriginal,
      mimeType: anexos.mimeType,
      tamanhoBytes: anexos.tamanhoBytes,
      createdAt: anexos.createdAt,
    })
    .from(anexos)
    .where(inArray(anexos.submissaoId, submissaoIds))
    .orderBy(asc(anexos.createdAt));
}

export async function buscarAnexoPorId(anexoId: string) {
  const [anexo] = await db
    .select()
    .from(anexos)
    .where(eq(anexos.id, anexoId))
    .limit(1);

  return anexo ?? null;
}

export async function deletarAnexoDb(anexoId: string) {
  const [removido] = await db
    .delete(anexos)
    .where(eq(anexos.id, anexoId))
    .returning();

  return removido ?? null;
}