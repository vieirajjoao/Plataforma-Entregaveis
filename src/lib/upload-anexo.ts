import { ApiClientError, apiRequest } from './api-client';

export const TAMANHO_MAXIMO_ANEXO_BYTES = 25 * 1024 * 1024; // 25 MB

export const MIME_TYPES_PERMITIDOS_ANEXO = new Set<string>([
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

export const ACCEPT_ANEXOS_ATRIBUTO =
  '.pdf,.png,.jpg,.jpeg,.webp,.txt,.md,.zip,.docx,.pptx,.xlsx';

export const DESCRICAO_ARQUIVOS_PERMITIDOS =
  'PDF, PNG, JPG, WEBP, TXT, MD, ZIP, DOCX, PPTX ou XLSX (máximo de 25 MB).';

export type EtapaUploadAnexo = 'preparando' | 'enviando' | 'confirmando';

export interface SignedUploadUrlResponse {
  storageKey: string;
  signedUrl: string;
  token: string;
}

export interface AnexoRegistrado {
  id: string;
  submissaoId: string;
  nomeOriginal: string;
  storageKey: string;
  mimeType: string;
  tamanhoBytes: number;
  enviadoPorId: string;
  createdAt: string;
}

export function resolverMimeTypeArquivo(file: File): string {
  const tipoInformado = file.type.trim().toLowerCase();
  if (tipoInformado) {
    return tipoInformado;
  }

  const nomeMinusculo = file.name.trim().toLowerCase();
  if (nomeMinusculo.endsWith('.md')) return 'text/markdown';
  if (nomeMinusculo.endsWith('.txt')) return 'text/plain';

  return 'application/octet-stream';
}

export function validarArquivoParaUpload(file: File): string | null {
  const nome = file.name.trim();
  if (!nome || nome.length > 255) {
    return 'O nome do arquivo selecionado é inválido.';
  }

  if (file.size <= 0) {
    return 'Não é possível enviar um arquivo vazio.';
  }

  if (file.size > TAMANHO_MAXIMO_ANEXO_BYTES) {
    return 'O arquivo ultrapassa o limite máximo de 25 MB.';
  }

  const mimeType = resolverMimeTypeArquivo(file);
  if (!MIME_TYPES_PERMITIDOS_ANEXO.has(mimeType)) {
    return 'Este tipo de arquivo não é permitido. Envie PDF, imagem, texto, ZIP ou arquivo do Office.';
  }

  return null;
}

export async function uploadAnexoSubmissao(params: {
  submissaoId: string;
  file: File;
  onEtapa?: (etapa: EtapaUploadAnexo) => void;
  signal?: AbortSignal;
}): Promise<AnexoRegistrado> {
  const { submissaoId, file, onEtapa, signal } = params;
  const mimeType = resolverMimeTypeArquivo(file);

  // Etapa 1: solicitar URL assinada de upload privado no servidor
  onEtapa?.('preparando');
  const uploadInfo = await apiRequest<SignedUploadUrlResponse>(
    `/api/v1/submissoes/${submissaoId}/anexos/upload-url`,
    {
      method: 'POST',
      body: {
        nomeOriginal: file.name,
        mimeType,
        tamanhoBytes: file.size,
      },
      signal,
    }
  );

  // Etapa 2: enviar o arquivo diretamente ao Storage privado usando a Signed Upload URL
  onEtapa?.('enviando');
  const uploadResponse = await fetch(uploadInfo.signedUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': mimeType,
      'x-upsert': 'false',
    },
    body: file,
    signal,
  });

  if (!uploadResponse.ok) {
    throw new ApiClientError(
      uploadResponse.status,
      'STORAGE_UPLOAD_FAILED',
      'Não foi possível enviar o arquivo para o armazenamento. Tente novamente.'
    );
  }

  // Etapa 3: confirmar e registrar os metadados do anexo na submissão
  onEtapa?.('confirmando');
  return apiRequest<AnexoRegistrado>(`/api/v1/submissoes/${submissaoId}/anexos`, {
    method: 'POST',
    body: {
      nomeOriginal: file.name,
      storageKey: uploadInfo.storageKey,
      mimeType,
      tamanhoBytes: file.size,
    },
    signal,
  });
}
