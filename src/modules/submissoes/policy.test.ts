import { describe, expect, it } from 'vitest';
import { ForbiddenError } from '@/src/core/auth';
import type { atividades } from '@/src/core/db/schemas';
import {
  exigirAtividadeAbertaParaEnvio,
  exigirSubmissaoEditavelPeloAluno,
  podeAlunoEditarSubmissao,
} from './policy';

type AtividadeRow = typeof atividades.$inferSelect;

function criarAtividade(overrides: Partial<AtividadeRow> = {}): AtividadeRow {
  const agora = new Date();
  return {
    id: '11111111-1111-4111-8111-111111111111',
    turmaId: '22222222-2222-4222-8222-222222222222',
    criadoPorId: '33333333-3333-4333-8333-333333333333',
    titulo: 'Entrega Parcial 1',
    descricao: 'Descrição da atividade',
    dataLimite: null,
    permiteAtraso: false,
    status: 'publicada',
    createdAt: agora,
    updatedAt: agora,
    deletedAt: null,
    ...overrides,
  };
}

describe('modules/submissoes/policy', () => {
  describe('podeAlunoEditarSubmissao', () => {
    it('permite edição quando status é enviada ou ajustes_solicitados', () => {
      expect(podeAlunoEditarSubmissao('enviada')).toBe(true);
      expect(podeAlunoEditarSubmissao('ajustes_solicitados')).toBe(true);
    });

    it('bloqueia edição quando status é recebida ou aprovada', () => {
      expect(podeAlunoEditarSubmissao('recebida')).toBe(false);
      expect(podeAlunoEditarSubmissao('aprovada')).toBe(false);
    });
  });

  describe('exigirSubmissaoEditavelPeloAluno', () => {
    it('não lança erro para status enviada e ajustes_solicitados', () => {
      expect(() => exigirSubmissaoEditavelPeloAluno('enviada')).not.toThrow();
      expect(() => exigirSubmissaoEditavelPeloAluno('ajustes_solicitados')).not.toThrow();
    });

    it('lança ForbiddenError para status recebida e aprovada', () => {
      expect(() => exigirSubmissaoEditavelPeloAluno('recebida')).toThrow(ForbiddenError);
      expect(() => exigirSubmissaoEditavelPeloAluno('aprovada')).toThrow(ForbiddenError);
    });
  });

  describe('exigirAtividadeAbertaParaEnvio', () => {
    it('lança ForbiddenError quando atividade está em rascunho ou encerrada', () => {
      const rascunho = criarAtividade({ status: 'rascunho' });
      const encerrada = criarAtividade({ status: 'encerrada' });

      expect(() => exigirAtividadeAbertaParaEnvio(rascunho)).toThrow(ForbiddenError);
      expect(() => exigirAtividadeAbertaParaEnvio(encerrada)).toThrow(ForbiddenError);
    });

    it('lança ForbiddenError quando atividade publicada não permite atraso e dataLimite está no passado', () => {
      const prazoPassado = new Date(Date.now() - 60_000);
      const atividadeVencida = criarAtividade({
        status: 'publicada',
        permiteAtraso: false,
        dataLimite: prazoPassado,
      });

      expect(() => exigirAtividadeAbertaParaEnvio(atividadeVencida)).toThrow(ForbiddenError);
      expect(() => exigirAtividadeAbertaParaEnvio(atividadeVencida)).toThrow(
        'O prazo desta atividade foi encerrado.'
      );
    });

    it('libera atividade publicada com prazo vencido quando permiteAtraso é true', () => {
      const prazoPassado = new Date(Date.now() - 60_000);
      const atividadeComAtraso = criarAtividade({
        status: 'publicada',
        permiteAtraso: true,
        dataLimite: prazoPassado,
      });

      expect(() => exigirAtividadeAbertaParaEnvio(atividadeComAtraso)).not.toThrow();
    });

    it('libera atividade publicada com prazo futuro ou sem dataLimite', () => {
      const prazoFuturo = new Date(Date.now() + 60_000);
      const comPrazoFuturo = criarAtividade({
        status: 'publicada',
        permiteAtraso: false,
        dataLimite: prazoFuturo,
      });
      const semPrazo = criarAtividade({
        status: 'publicada',
        permiteAtraso: false,
        dataLimite: null,
      });

      expect(() => exigirAtividadeAbertaParaEnvio(comPrazoFuturo)).not.toThrow();
      expect(() => exigirAtividadeAbertaParaEnvio(semPrazo)).not.toThrow();
    });

    it('libera atividade publicada vencida (com permiteAtraso = false) quando ignorarPrazo é true', () => {
      const prazoPassado = new Date(Date.now() - 60_000);
      const atividadeVencida = criarAtividade({
        status: 'publicada',
        permiteAtraso: false,
        dataLimite: prazoPassado,
      });

      expect(() =>
        exigirAtividadeAbertaParaEnvio(atividadeVencida, { ignorarPrazo: true })
      ).not.toThrow();
    });

    it('continua lançando ForbiddenError para atividade encerrada ou rascunho mesmo com ignorarPrazo = true', () => {
      const prazoPassado = new Date(Date.now() - 60_000);
      const encerrada = criarAtividade({
        status: 'encerrada',
        permiteAtraso: false,
        dataLimite: prazoPassado,
      });
      const rascunho = criarAtividade({
        status: 'rascunho',
        permiteAtraso: false,
        dataLimite: prazoPassado,
      });

      expect(() =>
        exigirAtividadeAbertaParaEnvio(encerrada, { ignorarPrazo: true })
      ).toThrow(ForbiddenError);
      expect(() =>
        exigirAtividadeAbertaParaEnvio(rascunho, { ignorarPrazo: true })
      ).toThrow(ForbiddenError);
    });
  });
});
