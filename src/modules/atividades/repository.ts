import { db, exigirRegistro } from '@/src/core/db';
import { atividades } from '@/src/core/db/schemas';
import { and, desc, eq, inArray, isNull } from 'drizzle-orm';

export async function buscarAtividadePorId(atividadeId: string) {
  const [atividade] = await db
    .select()
    .from(atividades)
    .where(and(eq(atividades.id, atividadeId), isNull(atividades.deletedAt)))
    .limit(1);

  return atividade ?? null;
}

export async function inserirAtividade(dados: {
  turmaId: string;
  criadoPorId: string;
  titulo: string;
  descricao: string;
  dataLimite: Date | null;
  permiteAtraso: boolean;
  status: 'rascunho' | 'publicada' | 'encerrada';
}) {
  const [criada] = await db.insert(atividades).values(dados).returning();
  return exigirRegistro(criada);
}

export async function atualizarAtividade(
  atividadeId: string,
  dados: Partial<{
    titulo: string;
    descricao: string;
    dataLimite: Date | null;
    permiteAtraso: boolean;
    status: 'rascunho' | 'publicada' | 'encerrada';
  }>
) {
  const [atualizada] = await db
    .update(atividades)
    .set({ ...dados, updatedAt: new Date() })
    .where(and(eq(atividades.id, atividadeId), isNull(atividades.deletedAt)))
    .returning();

  return atualizada ?? null;
}

export async function arquivarAtividadeDb(atividadeId: string) {
  const agora = new Date();
  const [arquivada] = await db
    .update(atividades)
    .set({ status: 'encerrada', deletedAt: agora, updatedAt: agora })
    .where(and(eq(atividades.id, atividadeId), isNull(atividades.deletedAt)))
    .returning();

  return arquivada ?? null;
}

export async function listarAtividadesPorTurma(
  turmaId: string,
  somenteVisiveisAluno = false
) {
  const filtros = [eq(atividades.turmaId, turmaId), isNull(atividades.deletedAt)];

  if (somenteVisiveisAluno) {
    filtros.push(inArray(atividades.status, ['publicada', 'encerrada']));
  }

  return db
    .select()
    .from(atividades)
    .where(and(...filtros))
    .orderBy(desc(atividades.createdAt));
}