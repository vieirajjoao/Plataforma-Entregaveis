import { db } from '@/src/core/db';
import { auditLogs, usuarios } from '@/src/core/db/schemas';
import { desc, eq } from 'drizzle-orm';

export interface InserirAuditLogInput {
  atorId: string;
  acao: string;
  entidade: string;
  entidadeId: string;
  metadados: Record<string, unknown>;
}

export async function inserirAuditLog(dados: InserirAuditLogInput) {
  await db.insert(auditLogs).values(dados);
}

export async function buscarLogsAuditoriaRecentes(limite: number) {
  return db
    .select({
      id: auditLogs.id,
      acao: auditLogs.acao,
      entidade: auditLogs.entidade,
      entidadeId: auditLogs.entidadeId,
      metadados: auditLogs.metadados,
      createdAt: auditLogs.createdAt,
      atorId: usuarios.id,
      atorNome: usuarios.nome,
      atorRole: usuarios.role,
    })
    .from(auditLogs)
    .innerJoin(usuarios, eq(auditLogs.atorId, usuarios.id))
    .orderBy(desc(auditLogs.createdAt))
    .limit(limite);
}