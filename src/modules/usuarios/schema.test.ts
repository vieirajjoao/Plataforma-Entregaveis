import { describe, expect, it } from 'vitest';
import { criarAlunoSchema, trocarPropriaSenhaSchema } from './schema';

describe('modules/usuarios/schema', () => {
  describe('criarAlunoSchema', () => {
    it('rejeita quando faltam ambos login e email', () => {
      const resultado = criarAlunoSchema.safeParse({
        nome: 'Ana Clara',
      });

      expect(resultado.success).toBe(false);
      if (!resultado.success) {
        expect(resultado.error.issues[0]?.message).toBe(
          'Informe ao menos um login ou e-mail para o aluno.'
        );
      }
    });

    it('aceita aluno válido com apenas login ou apenas email', () => {
      const comLogin = criarAlunoSchema.safeParse({
        nome: 'Ana Clara',
        login: 'ana.clara_01',
      });
      const comEmail = criarAlunoSchema.safeParse({
        nome: 'Ana Clara',
        email: 'ana.clara@escola.edu.br',
      });

      expect(comLogin.success).toBe(true);
      expect(comEmail.success).toBe(true);
    });

    it('normaliza login com espaços nas pontas e letras maiúsculas para minúsculas', () => {
      const resultado = criarAlunoSchema.safeParse({
        nome: 'João Silva',
        login: '  Joao.Silva_01  ',
      });

      expect(resultado.success).toBe(true);
      if (resultado.success) {
        expect(resultado.data.login).toBe('joao.silva_01');
      }
    });

    it('rejeita login com caracteres inválidos (espaços, acentos ou símbolos não permitidos)', () => {
      const loginsInvalidos = ['joao silva', 'joão.silva', 'aluno@2026', 'aluno/1', 'ab'];

      for (const login of loginsInvalidos) {
        const resultado = criarAlunoSchema.safeParse({
          nome: 'João Silva',
          login,
        });
        expect(resultado.success).toBe(false);
      }
    });
  });

  describe('trocarPropriaSenhaSchema', () => {
    it('rejeita senha com menos de 8 caracteres', () => {
      const resultadoCurto = trocarPropriaSenhaSchema.safeParse({ novaSenha: '1234567' });
      const resultadoVazio = trocarPropriaSenhaSchema.safeParse({ novaSenha: '' });

      expect(resultadoCurto.success).toBe(false);
      expect(resultadoVazio.success).toBe(false);
      if (!resultadoCurto.success) {
        expect(resultadoCurto.error.issues[0]?.message).toBe(
          'A nova senha deve ter no mínimo 8 caracteres.'
        );
      }
    });

    it('aceita senha com 8 ou mais caracteres até o limite de 128', () => {
      expect(trocarPropriaSenhaSchema.safeParse({ novaSenha: 'Senha@12' }).success).toBe(true);
      expect(
        trocarPropriaSenhaSchema.safeParse({ novaSenha: 'a'.repeat(128) }).success
      ).toBe(true);
      expect(
        trocarPropriaSenhaSchema.safeParse({ novaSenha: 'a'.repeat(129) }).success
      ).toBe(false);
    });
  });
});
