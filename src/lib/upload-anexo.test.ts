import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError } from './api-client';
import {
  uploadAnexoSubmissao,
  validarArquivoParaUpload,
  type AnexoRegistrado,
  type EtapaUploadAnexo,
} from './upload-anexo';

const SUBMISSAO_ID = '33333333-3333-4333-8333-333333333333';
const STORAGE_KEY =
  'turmas/11111111-1111-4111-8111-111111111111/atividades/22222222-2222-4222-8222-222222222222/alunos/55555555-5555-4555-8555-555555555555/uuid-relatorio.pdf';
const SIGNED_UPLOAD_URL =
  'https://dummy.supabase.co/storage/v1/object/upload/sign/entregaveis/arquivo.pdf?token=abc123';

function criarArquivoTeste(
  conteudo = 'conteudo-pdf',
  nome = 'relatorio.pdf',
  tipo = 'application/pdf'
): File {
  return new File([conteudo], nome, { type: tipo });
}

describe('lib/upload-anexo', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('executa as 3 etapas na ordem correta e retorna o anexo confirmado', async () => {
    const file = criarArquivoTeste();
    const etapas: EtapaUploadAnexo[] = [];
    const anexoConfirmado: AnexoRegistrado = {
      id: '44444444-4444-4444-8444-444444444444',
      submissaoId: SUBMISSAO_ID,
      nomeOriginal: 'relatorio.pdf',
      storageKey: STORAGE_KEY,
      mimeType: 'application/pdf',
      tamanhoBytes: file.size,
      enviadoPorId: '55555555-5555-4555-8555-555555555555',
      createdAt: '2026-11-30T17:00:00.000Z',
    };

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              storageKey: STORAGE_KEY,
              signedUrl: SIGNED_UPLOAD_URL,
              token: 'abc123',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ Key: STORAGE_KEY }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: anexoConfirmado }), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        })
      );

    vi.stubGlobal('fetch', fetchMock);

    const resultado = await uploadAnexoSubmissao({
      submissaoId: SUBMISSAO_ID,
      file,
      onEtapa: (etapa) => etapas.push(etapa),
    });

    expect(resultado).toEqual(anexoConfirmado);
    expect(etapas).toEqual(['preparando', 'enviando', 'confirmando']);
    expect(fetchMock).toHaveBeenCalledTimes(3);

    // Etapa 1
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      `/api/v1/submissoes/${SUBMISSAO_ID}/anexos/upload-url`,
      expect.objectContaining({
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nomeOriginal: 'relatorio.pdf',
          mimeType: 'application/pdf',
          tamanhoBytes: file.size,
        }),
      })
    );

    // Etapa 2
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      SIGNED_UPLOAD_URL,
      expect.objectContaining({
        method: 'PUT',
        headers: {
          'Content-Type': 'application/pdf',
          'x-upsert': 'false',
        },
        body: file,
      })
    );

    // Etapa 3
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      `/api/v1/submissoes/${SUBMISSAO_ID}/anexos`,
      expect.objectContaining({
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nomeOriginal: 'relatorio.pdf',
          storageKey: STORAGE_KEY,
          mimeType: 'application/pdf',
          tamanhoBytes: file.size,
        }),
      })
    );
  });

  it('interrompe na etapa 1 em caso de erro sem tentar upload nem confirmação', async () => {
    const file = criarArquivoTeste();
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            code: 'FORBIDDEN',
            message: 'Esta entrega já foi marcada como recebida pelo professor.',
          },
        }),
        { status: 403, headers: { 'Content-Type': 'application/json' } }
      )
    );

    vi.stubGlobal('fetch', fetchMock);

    await expect(
      uploadAnexoSubmissao({ submissaoId: SUBMISSAO_ID, file })
    ).rejects.toSatisfy((erro: unknown) => {
      expect(erro).toBeInstanceOf(ApiClientError);
      const apiErr = erro as ApiClientError;
      expect(apiErr.status).toBe(403);
      expect(apiErr.code).toBe('FORBIDDEN');
      return true;
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('lança erro amigável em falha HTTP na etapa 2 e não chama a etapa 3', async () => {
    const file = criarArquivoTeste();
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              storageKey: STORAGE_KEY,
              signedUrl: SIGNED_UPLOAD_URL,
              token: 'abc123',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(new Response('Storage error', { status: 500 }));

    vi.stubGlobal('fetch', fetchMock);

    await expect(
      uploadAnexoSubmissao({ submissaoId: SUBMISSAO_ID, file })
    ).rejects.toSatisfy((erro: unknown) => {
      expect(erro).toBeInstanceOf(ApiClientError);
      const apiErr = erro as ApiClientError;
      expect(apiErr.status).toBe(500);
      expect(apiErr.code).toBe('STORAGE_UPLOAD_FAILED');
      expect(apiErr.message).toContain('armazenamento');
      return true;
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('propaga ApiClientError quando a confirmação na etapa 3 falha', async () => {
    const file = criarArquivoTeste();
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              storageKey: STORAGE_KEY,
              signedUrl: SIGNED_UPLOAD_URL,
              token: 'abc123',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: 'VALIDATION_ERROR',
              message: 'Metadados do anexo inválidos.',
            },
          }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        )
      );

    vi.stubGlobal('fetch', fetchMock);

    await expect(
      uploadAnexoSubmissao({ submissaoId: SUBMISSAO_ID, file })
    ).rejects.toSatisfy((erro: unknown) => {
      expect(erro).toBeInstanceOf(ApiClientError);
      const apiErr = erro as ApiClientError;
      expect(apiErr.status).toBe(400);
      expect(apiErr.code).toBe('VALIDATION_ERROR');
      expect(apiErr.message).toBe('Metadados do anexo inválidos.');
      return true;
    });

    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('valida tipo e tamanho do arquivo no cliente antes do upload', () => {
    expect(validarArquivoParaUpload(criarArquivoTeste())).toBeNull();
    expect(
      validarArquivoParaUpload(criarArquivoTeste('', 'vazio.pdf', 'application/pdf'))
    ).toContain('vazio');
    expect(
      validarArquivoParaUpload(
        criarArquivoTeste('bin', 'programa.exe', 'application/x-msdownload')
      )
    ).toContain('não é permitido');
  });
});
