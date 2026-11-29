import { z } from 'zod';

export const solicitarUploadAnexoSchema = z.object({
  submissaoId: z.string().uuid('ID da submissão inválido.'),
  nomeOriginal: z.string().trim().min(1, 'Nome do arquivo é obrigatório.').max(255),
  mimeType: z.string().trim().min(1, 'Tipo MIME é obrigatório.').max(120),
  tamanhoBytes: z
    .number()
    .int()
    .positive()
    .max(25 * 1024 * 1024, 'Arquivo excede o limite de 25 MB.'),
});

export const salvarSubmissaoSchema = z.object({
  atividadeId: z.string().uuid('ID da atividade inválido.'),
  textoResposta: z.string().trim().min(1, 'Escreva uma resposta ou descrição da entrega.'),
});

export const revisarSubmissaoSchema = z.object({
  submissaoId: z.string().uuid('ID da submissão inválido.'),
  status: z.enum(['recebida', 'ajustes_solicitados', 'aprovada']),
  feedbackProfessor: z.string().trim().max(5000).nullable().optional(),
});

export const registrarAnexoSchema = z.object({
  submissaoId: z.string().uuid('ID da submissão inválido.'),
  nomeOriginal: z.string().trim().min(1).max(255),
  storageKey: z.string().trim().min(1),
  mimeType: z.string().trim().min(1).max(120),
  tamanhoBytes: z.number().int().positive().max(25 * 1024 * 1024, 'Arquivo excede o limite de 25 MB.'),
});