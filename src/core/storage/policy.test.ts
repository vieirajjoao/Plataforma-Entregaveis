import { describe, expect, it } from 'vitest';
import { ValidationError } from '@/src/core/auth';
import {
  construirChaveStorage,
  sanitizarNomeArquivo,
  TAMANHO_MAXIMO_ANEXO_BYTES,
  validarMetadadosArquivo,
} from './policy';

describe('core/storage/policy', () => {
  describe('sanitizarNomeArquivo', () => {
    it('remove tentativas de path traversal POSIX e Windows mantendo apenas o nome final seguro', () => {
      expect(sanitizarNomeArquivo('../../etc/passwd')).toBe('passwd');
      expect(sanitizarNomeArquivo('..\\..\\secret.pdf')).toBe('secret.pdf');
      expect(sanitizarNomeArquivo('/var/tmp/subpasta/../trabalho.docx')).toBe('trabalho.docx');
    });

    it('normaliza acentos, substitui espaços/símbolos, colapsa múltiplos pontos e remove prefixos inválidos', () => {
      const normalizado = sanitizarNomeArquivo('Relatório Final (v1).pdf');
      expect(normalizado).toBe('Relatorio_Final__v1_.pdf');
      expect(normalizado).not.toMatch(/[áàâãéêíóôõúç\s]/i);

      expect(sanitizarNomeArquivo('a..b...pdf')).toBe('a.b.pdf');
      expect(sanitizarNomeArquivo('.._-documento.pdf')).toBe('documento.pdf');
      expect(sanitizarNomeArquivo('___---.relatorio.txt')).toBe('relatorio.txt');
    });

    it('trunca nomes longos para no máximo 120 caracteres', () => {
      const nomeLongo = `${'a'.repeat(150)}.pdf`;
      const resultado = sanitizarNomeArquivo(nomeLongo);

      expect(resultado).toHaveLength(120);
      expect(resultado).toBe('a'.repeat(120));
    });

    it('retorna "arquivo" quando a entrada resulta vazia após sanitização', () => {
      expect(sanitizarNomeArquivo('...')).toBe('arquivo');
      expect(sanitizarNomeArquivo('///')).toBe('arquivo');
      expect(sanitizarNomeArquivo('   ')).toBe('arquivo');
      expect(sanitizarNomeArquivo('')).toBe('arquivo');
      expect(sanitizarNomeArquivo('..__--')).toBe('arquivo');
    });
  });

  describe('validarMetadadosArquivo', () => {
    it('aceita metadados válidos, incluindo mimeType em maiúsculas e limite exato de 25 MB', () => {
      expect(() =>
        validarMetadadosArquivo({
          nomeOriginal: 'entrega-tcc.pdf',
          mimeType: 'APPLICATION/PDF',
          tamanhoBytes: TAMANHO_MAXIMO_ANEXO_BYTES,
        })
      ).not.toThrow();

      expect(() =>
        validarMetadadosArquivo({
          nomeOriginal: 'captura.png',
          mimeType: 'image/png',
          tamanhoBytes: 1,
        })
      ).not.toThrow();
    });

    it('lança ValidationError para nome vazio, apenas espaços ou maior que 255 caracteres', () => {
      expect(() =>
        validarMetadadosArquivo({
          nomeOriginal: '',
          mimeType: 'application/pdf',
          tamanhoBytes: 1024,
        })
      ).toThrow(ValidationError);

      expect(() =>
        validarMetadadosArquivo({
          nomeOriginal: '     ',
          mimeType: 'application/pdf',
          tamanhoBytes: 1024,
        })
      ).toThrow(ValidationError);

      expect(() =>
        validarMetadadosArquivo({
          nomeOriginal: `${'x'.repeat(252)}.pdf`,
          mimeType: 'application/pdf',
          tamanhoBytes: 1024,
        })
      ).toThrow(ValidationError);
    });

    it('lança ValidationError para mimeType não permitido', () => {
      const mimesBloqueados = [
        'application/x-msdownload',
        'text/html',
        'image/svg+xml',
      ];

      for (const mimeType of mimesBloqueados) {
        expect(() =>
          validarMetadadosArquivo({
            nomeOriginal: 'arquivo.bin',
            mimeType,
            tamanhoBytes: 512,
          })
        ).toThrow(ValidationError);
      }
    });

    it('lança ValidationError para tamanhoBytes <= 0, não inteiro ou acima de 25 MB', () => {
      const tamanhosInvalidos = [0, -1, 10.5, TAMANHO_MAXIMO_ANEXO_BYTES + 1];

      for (const tamanhoBytes of tamanhosInvalidos) {
        expect(() =>
          validarMetadadosArquivo({
            nomeOriginal: 'trabalho.pdf',
            mimeType: 'application/pdf',
            tamanhoBytes,
          })
        ).toThrow(ValidationError);
      }
    });
  });

  describe('construirChaveStorage', () => {
    it('monta a chave exata no padrão esperado quando idUnico é informado', () => {
      const chave = construirChaveStorage({
        turmaId: 'turma-1',
        atividadeId: 'atv-2',
        alunoId: 'aluno-3',
        nomeOriginal: '../../Relatório Final.pdf',
        idUnico: 'uuid-fixo-123',
      });

      expect(chave).toBe(
        'turmas/turma-1/atividades/atv-2/alunos/aluno-3/uuid-fixo-123-Relatorio_Final.pdf'
      );
    });

    it('gera prefixo único automaticamente quando idUnico é omitido', () => {
      const base = {
        turmaId: 'turma-10',
        atividadeId: 'atv-20',
        alunoId: 'aluno-30',
        nomeOriginal: 'resumo.pdf',
      };

      const chave1 = construirChaveStorage(base);
      const chave2 = construirChaveStorage(base);

      expect(chave1).not.toBe(chave2);
      expect(chave1).toMatch(
        /^turmas\/turma-10\/atividades\/atv-20\/alunos\/aluno-30\/[0-9a-f-]{36}-resumo\.pdf$/
      );
      expect(chave2).toMatch(
        /^turmas\/turma-10\/atividades\/atv-20\/alunos\/aluno-30\/[0-9a-f-]{36}-resumo\.pdf$/
      );
    });
  });
});
