import { describe, expect, it } from 'vitest';
import { registrarAnexoSchema, solicitarUploadAnexoSchema } from './schema';

const SUBMISSAO_ID = '11111111-1111-4111-8111-111111111111';
const LIMITE_25_MB = 25 * 1024 * 1024;

describe('modules/submissoes/schema', () => {
  describe('solicitarUploadAnexoSchema', () => {
    it('aceita payload válido até exatamente 25 MB', () => {
      const resultado = solicitarUploadAnexoSchema.safeParse({
        submissaoId: SUBMISSAO_ID,
        nomeOriginal: 'relatorio-final.pdf',
        mimeType: 'application/pdf',
        tamanhoBytes: LIMITE_25_MB,
      });

      expect(resultado.success).toBe(true);
    });

    it('rejeita arquivo acima de 25 MB', () => {
      const resultado = solicitarUploadAnexoSchema.safeParse({
        submissaoId: SUBMISSAO_ID,
        nomeOriginal: 'apresentacao.pptx',
        mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        tamanhoBytes: LIMITE_25_MB + 1,
      });

      expect(resultado.success).toBe(false);
      if (!resultado.success) {
        expect(resultado.error.issues[0]?.message).toBe('Arquivo excede o limite de 25 MB.');
      }
    });

    it('rejeita tamanhoBytes igual a zero, negativo ou não inteiro', () => {
      for (const tamanhoBytes of [0, -1, -512, 100.5]) {
        const resultado = solicitarUploadAnexoSchema.safeParse({
          submissaoId: SUBMISSAO_ID,
          nomeOriginal: 'arquivo.pdf',
          mimeType: 'application/pdf',
          tamanhoBytes,
        });

        expect(resultado.success).toBe(false);
      }
    });

    it('rejeita ausência ou valores vazios nos campos obrigatórios', () => {
      const casosInvalidos = [
        {
          submissaoId: 'id-invalido',
          nomeOriginal: 'arquivo.pdf',
          mimeType: 'application/pdf',
          tamanhoBytes: 1024,
        },
        {
          submissaoId: SUBMISSAO_ID,
          nomeOriginal: '   ',
          mimeType: 'application/pdf',
          tamanhoBytes: 1024,
        },
        {
          submissaoId: SUBMISSAO_ID,
          nomeOriginal: 'arquivo.pdf',
          mimeType: '   ',
          tamanhoBytes: 1024,
        },
        {
          submissaoId: SUBMISSAO_ID,
          nomeOriginal: 'arquivo.pdf',
          mimeType: 'application/pdf',
        },
      ];

      for (const payload of casosInvalidos) {
        const resultado = solicitarUploadAnexoSchema.safeParse(payload);
        expect(resultado.success).toBe(false);
      }
    });
  });

  describe('registrarAnexoSchema', () => {
    it('aceita metadados válidos até exatamente 25 MB', () => {
      const resultado = registrarAnexoSchema.safeParse({
        submissaoId: SUBMISSAO_ID,
        nomeOriginal: 'relatorio-final.pdf',
        storageKey: 'turmas/t1/submissoes/s1/relatorio-final.pdf',
        mimeType: 'application/pdf',
        tamanhoBytes: LIMITE_25_MB,
      });

      expect(resultado.success).toBe(true);
    });

    it('rejeita arquivo acima de 25 MB', () => {
      const resultado = registrarAnexoSchema.safeParse({
        submissaoId: SUBMISSAO_ID,
        nomeOriginal: 'video-grande.mp4',
        storageKey: 'turmas/t1/submissoes/s1/video-grande.mp4',
        mimeType: 'video/mp4',
        tamanhoBytes: LIMITE_25_MB + 1,
      });

      expect(resultado.success).toBe(false);
      if (!resultado.success) {
        expect(resultado.error.issues[0]?.message).toBe('Arquivo excede o limite de 25 MB.');
      }
    });

    it('rejeita tamanhoBytes igual a zero, negativo ou não inteiro', () => {
      for (const tamanhoBytes of [0, -1, -1024, 1024.5]) {
        const resultado = registrarAnexoSchema.safeParse({
          submissaoId: SUBMISSAO_ID,
          nomeOriginal: 'arquivo.pdf',
          storageKey: 'turmas/t1/submissoes/s1/arquivo.pdf',
          mimeType: 'application/pdf',
          tamanhoBytes,
        });

        expect(resultado.success).toBe(false);
      }
    });
  });
});
