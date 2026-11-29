import { exigirPermissao, type SessionActor } from '@/src/core/auth';
import { buscarLogsAuditoriaRecentes, inserirAuditLog } from './repository';

export interface RegistrarAuditoriaInput {
  atorId: string;
  acao: string;
  entidade: string;
  entidadeId: string;
  metadados?: Record<string, unknown>;
}

export async function registrarAuditoria(input: RegistrarAuditoriaInput) {
  await inserirAuditLog({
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
  return buscarLogsAuditoriaRecentes(safeLimit);
}