import { pgEnum } from 'drizzle-orm/pg-core';

export const userRoleEnum = pgEnum('user_role', ['admin', 'professor', 'aluno']);

export const docenteVinculoEnum = pgEnum('docente_vinculo', [
  'substituto',
  'auxiliar',
]);

export const matriculaStatusEnum = pgEnum('matricula_status', [
  'ativa',
  'concluida',
  'trancada',
  'removida',
]);

export const atividadeStatusEnum = pgEnum('atividade_status', [
  'rascunho',
  'publicada',
  'encerrada',
]);

export const submissaoStatusEnum = pgEnum('submissao_status', [
  'enviada',
  'recebida',
  'ajustes_solicitados',
  'aprovada',
]);