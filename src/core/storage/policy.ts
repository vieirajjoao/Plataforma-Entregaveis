import { randomUUID } from 'node:crypto';
import { ValidationError } from '@/src/core/auth';

export const TAMANHO_MAXIMO_ANEXO_BYTES = 25 * 1024 * 1024; // 25 MB

export const MIME_TYPES_PERMITIDOS = new Set<string>([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
  'text/markdown',
  'application/zip',
  'application/x-zip-compressed',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

export interface ArquivoMetadadosInput {
  nomeOriginal: string;
  mimeType: string;
  tamanhoBytes: number;
}

export function sanitizarNomeArquivo(nomeOriginal: string): string {
  const semCaminho = nomeOriginal.replace(/\\/g, '/').split('/').pop() ?? '';
  const normalizado = semCaminho
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/\.{2,}/g, '.')
    .replace(/^[._-]+/, '');

  const limitado = normalizado.slice(0, 120);
  return limitado || 'arquivo';
}

export function validarMetadadosArquivo(input: ArquivoMetadadosInput): void {
  const nome = input.nomeOriginal.trim();
  if (!nome || nome.length > 255) {
    throw new ValidationError('Nome do arquivo inválido.');
  }

  if (!MIME_TYPES_PERMITIDOS.has(input.mimeType.toLowerCase())) {
    throw new ValidationError('Tipo de arquivo não permitido para envio.');
  }

  if (
    !Number.isInteger(input.tamanhoBytes) ||
    input.tamanhoBytes <= 0 ||
    input.tamanhoBytes > TAMANHO_MAXIMO_ANEXO_BYTES
  ) {
    throw new ValidationError('O arquivo deve ter entre 1 byte e 25 MB.');
  }
}

export function construirChaveStorage(params: {
  turmaId: string;
  atividadeId: string;
  alunoId: string;
  nomeOriginal: string;
  idUnico?: string;
}): string {
  const nomeSeguro = sanitizarNomeArquivo(params.nomeOriginal);
  const prefixo = params.idUnico ?? randomUUID();

  return `turmas/${params.turmaId}/atividades/${params.atividadeId}/alunos/${params.alunoId}/${prefixo}-${nomeSeguro}`;
}