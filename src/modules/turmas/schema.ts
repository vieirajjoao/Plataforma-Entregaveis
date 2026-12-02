import { z } from 'zod';

export const criarTurmaSchema = z.object({
  nome: z.string().trim().min(2, 'Nome da turma deve ter ao menos 2 caracteres.').max(255),
  sala: z.string().trim().min(1, 'Sala é obrigatória.').max(100),
  periodoLetivo: z.string().trim().min(4, 'Informe o período letivo (ex: 2026.2).').max(20),
  professorResponsavelId: z.string().uuid('ID do professor inválido.').optional(),
});

export const vincularDocenteSchema = z.object({
  turmaId: z.string().uuid('ID da turma inválido.'),
  professorId: z.string().uuid('ID do professor inválido.'),
  vinculo: z.enum(['substituto', 'auxiliar']).default('substituto'),
  validoAte: z.coerce.date().nullable().optional(),
});

export type CriarTurmaInput = z.infer<typeof criarTurmaSchema>;
export type VincularDocenteInput = z.infer<typeof vincularDocenteSchema>;