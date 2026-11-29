import { z } from 'zod';

export const matricularAlunoSchema = z.object({
  turmaId: z.string().uuid('ID da turma inválido.'),
  alunoId: z.string().uuid('ID do aluno inválido.'),
});

export const alterarStatusMatriculaSchema = z.object({
  turmaId: z.string().uuid('ID da turma inválido.'),
  alunoId: z.string().uuid('ID do aluno inválido.'),
  status: z.enum(['ativa', 'concluida', 'trancada', 'removida']),
});

export type MatricularAlunoInput = z.infer<typeof matricularAlunoSchema>;
export type AlterarStatusMatriculaInput = z.infer<typeof alterarStatusMatriculaSchema>;