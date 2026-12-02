import { ForbiddenError } from '@/src/core/auth';
import type { atividades, submissoes } from '@/src/core/db/schemas';

type SubmissaoStatus = (typeof submissoes.$inferSelect)['status'];
type AtividadeRow = typeof atividades.$inferSelect;

export const STATUS_EDITAVEIS_PELO_ALUNO: readonly SubmissaoStatus[] = [
  'enviada',
  'ajustes_solicitados',
];

export function podeAlunoEditarSubmissao(status: SubmissaoStatus): boolean {
  return STATUS_EDITAVEIS_PELO_ALUNO.includes(status);
}

export function exigirSubmissaoEditavelPeloAluno(status: SubmissaoStatus): void {
  if (!podeAlunoEditarSubmissao(status)) {
    throw new ForbiddenError(
      'Esta entrega já foi marcada como recebida pelo professor e não pode mais ser editada.'
    );
  }
}

export function exigirAtividadeAbertaParaEnvio(
  atividade: AtividadeRow,
  options?: { ignorarPrazo?: boolean }
): void {
  if (atividade.status !== 'publicada') {
    throw new ForbiddenError('Esta atividade não está aberta para envio ou edição.');
  }

  if (
    !options?.ignorarPrazo &&
    !atividade.permiteAtraso &&
    atividade.dataLimite &&
    atividade.dataLimite.getTime() < Date.now()
  ) {
    throw new ForbiddenError('O prazo desta atividade foi encerrado.');
  }
}