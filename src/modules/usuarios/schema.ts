import { z } from 'zod';

const loginRegex = /^[a-z0-9._-]+$/;

export const criarProfessorSchema = z.object({
  nome: z.string().trim().min(2, 'Nome deve ter ao menos 2 caracteres.').max(255),
  email: z.string().trim().toLowerCase().email('E-mail inválido.').max(255),
});

export const criarAlunoSchema = z
  .object({
    nome: z.string().trim().min(2, 'Nome deve ter ao menos 2 caracteres.').max(255),
    // Normaliza para minúscula antes do regex para aceitar digitação mista (ex: "Joao.Silva") sem erro de UX.
    login: z
      .string()
      .trim()
      .toLowerCase()
      .min(3, 'Login deve ter ao menos 3 caracteres.')
      .max(100)
      .regex(loginRegex, 'Login deve conter apenas letras minúsculas, números, ".", "_" ou "-".')
      .optional(),
    email: z.string().trim().toLowerCase().email('E-mail inválido.').max(255).optional(),
    turmaId: z.string().uuid('ID da turma inválido.').optional(),
  })
  .refine((data) => Boolean(data.login || data.email), {
    message: 'Informe ao menos um login ou e-mail para o aluno.',
  });

export const resetarSenhaSchema = z.object({
  usuarioId: z.string().uuid('ID do usuário inválido.'),
});

export const trocarPropriaSenhaSchema = z.object({
  novaSenha: z.string().min(8, 'A nova senha deve ter no mínimo 8 caracteres.').max(128),
});

export const alterarAtivoSchema = z.object({
  usuarioId: z.string().uuid('ID do usuário inválido.'),
  ativo: z.boolean(),
});

export const loginSchema = z.object({
  identificador: z
    .string()
    .trim()
    .min(3, 'Informe seu e-mail ou login.')
    .max(255),
  senha: z.string().min(1, 'Informe sua senha.').max(128),
});

export const recuperarSenhaSchema = z.object({
  email: z.string().trim().toLowerCase().email('Informe um e-mail válido.').max(255),
});

