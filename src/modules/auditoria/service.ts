import { exigirPermissao, type SessionActor } from '@/src/core/auth';
import { db } from '@/src/core/db';
import { auditLogs, usuarios } from '@/src/core/db/schemas';
import { desc, eq } from 'drizzle-orm';

export interface RegistrarAuditoriaInput {
  atorId: string;
  acao: string;
  entidade: string;
  entidadeId: string;
  metadados?: Record<string, unknown>;
}

export async function registrarAuditoria(input: RegistrarAuditoriaInput) {
  await db.insert(auditLogs).values({
    atorId: input.atorId,
    acao: input.acao,
    entidade: input.entidade,
    entidadeId: input.entidadeId,
    metadados: input.metadados ?? {},
  });
}

export async function listarLogsAuditoria(actor: SessionActor | null, limite = 50) {
  exigirPermissao(actor, 'auditoria:read');

  const safeLimit = Math.min(Math.max(limite, 1), 200);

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
    .limit(safeLimit);
}