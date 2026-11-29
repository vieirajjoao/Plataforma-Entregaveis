import { z } from 'zod';

export const criarAtividadeSchema = z.object({
  turmaId: z.string().uuid('ID da turma inválido.'),
  titulo: z.string().trim().min(2, 'Título deve ter ao menos 2 caracteres.').max(255),
  descricao: z.string().trim().min(1, 'Descrição é obrigatória.'),
  dataLimite: z.coerce.date().nullable().optional(),
  permiteAtraso: z.boolean().default(true),
  status: z.enum(['rascunho', 'publicada', 'encerrada']).default('publicada'),
});

export const atualizarAtividadeSchema = z.object({
  atividadeId: z.string().uuid('ID da atividade inválido.'),
  titulo: z.string().trim().min(2).max(255).optional(),
  descricao: z.string().trim().min(1).optional(),
  dataLimite: z.coerce.date().nullable().optional(),
  permiteAtraso: z.boolean().optional(),
  status: z.enum(['rascunho', 'publicada', 'encerrada']).optional(),
});