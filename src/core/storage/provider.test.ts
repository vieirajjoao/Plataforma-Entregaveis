import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const createSignedUploadUrlMock = vi.fn();
const createSignedUrlMock = vi.fn();
const removeMock = vi.fn();
const fromMock = vi.fn();
const createClientMock = vi.fn();

vi.mock('@supabase/supabase-js', () => ({
  createClient: createClientMock,
}));

async function carregarProvider() {
  const [provider, auth] = await Promise.all([
    import('./provider'),
    import('@/src/core/auth'),
  ]);

  return {
    criarUrlUploadAssinada: provider.criarUrlUploadAssinada,
    criarUrlDownloadAssinada: provider.criarUrlDownloadAssinada,
    removerArquivoStorage: provider.removerArquivoStorage,
    DomainError: auth.DomainError,
  };
}

function configurarCredenciaisStorage(bucket?: string): void {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://projeto-teste.supabase.co');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-role-secret-teste');
  if (bucket !== undefined) {
    vi.stubEnv('SUPABASE_STORAGE_BUCKET', bucket);
  }
}

describe('core/storage/provider', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', undefined);
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', undefined);
    vi.stubEnv('SUPABASE_STORAGE_BUCKET', undefined);

    fromMock.mockReturnValue({
      createSignedUploadUrl: createSignedUploadUrlMock,
      createSignedUrl: createSignedUrlMock,
      remove: removeMock,
    });
    createClientMock.mockReturnValue({
      storage: {
        from: fromMock,
      },
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  describe('configuração ausente', () => {
    it('lança DomainError (STORAGE_CONFIG_ERROR, 500) quando URL e service role estão indefinidas', async () => {
      const { criarUrlUploadAssinada, DomainError } = await carregarProvider();

      await expect(criarUrlUploadAssinada('turmas/t1/arq.pdf')).rejects.toMatchObject({
        code: 'STORAGE_CONFIG_ERROR',
        statusCode: 500,
      });

      await expect(criarUrlUploadAssinada('turmas/t1/arq.pdf')).rejects.toBeInstanceOf(
        DomainError
      );
      expect(createClientMock).not.toHaveBeenCalled();
    });

    it('lança DomainError (STORAGE_CONFIG_ERROR, 500) quando apenas SUPABASE_SERVICE_ROLE_KEY falta', async () => {
      vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://projeto-teste.supabase.co');
      const { criarUrlDownloadAssinada, DomainError } = await carregarProvider();

      const erro = await criarUrlDownloadAssinada('turmas/t1/arq.pdf').catch(
        (cause: unknown) => cause
      );

      expect(erro).toBeInstanceOf(DomainError);
      expect(erro).toMatchObject({
        code: 'STORAGE_CONFIG_ERROR',
        statusCode: 500,
      });
      expect(createClientMock).not.toHaveBeenCalled();
    });

    it('lança DomainError (STORAGE_CONFIG_ERROR, 500) quando apenas NEXT_PUBLIC_SUPABASE_URL falta', async () => {
      vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-role-secret-teste');
      const { removerArquivoStorage, DomainError } = await carregarProvider();

      const erro = await removerArquivoStorage('turmas/t1/arq.pdf').catch(
        (cause: unknown) => cause
      );

      expect(erro).toBeInstanceOf(DomainError);
      expect(erro).toMatchObject({
        code: 'STORAGE_CONFIG_ERROR',
        statusCode: 500,
      });
      expect(createClientMock).not.toHaveBeenCalled();
    });
  });

  describe('criarUrlUploadAssinada', () => {
    it('usa o bucket padrão "entregaveis" quando SUPABASE_STORAGE_BUCKET não está definida e retorna dados assinados', async () => {
      configurarCredenciaisStorage();
      createSignedUploadUrlMock.mockResolvedValueOnce({
        data: {
          path: 'turmas/t1/atividades/a1/alunos/u1/id-trabalho.pdf',
          signedUrl: 'https://storage.supabase.co/upload-assinado',
          token: 'token-upload-123',
        },
        error: null,
      });

      const { criarUrlUploadAssinada } = await carregarProvider();
      const resultado = await criarUrlUploadAssinada(
        'turmas/t1/atividades/a1/alunos/u1/id-trabalho.pdf'
      );

      expect(createClientMock).toHaveBeenCalledWith(
        'https://projeto-teste.supabase.co',
        'service-role-secret-teste',
        {
          auth: { autoRefreshToken: false, persistSession: false },
        }
      );
      expect(fromMock).toHaveBeenCalledWith('entregaveis');
      expect(createSignedUploadUrlMock).toHaveBeenCalledWith(
        'turmas/t1/atividades/a1/alunos/u1/id-trabalho.pdf'
      );
      expect(resultado).toEqual({
        storageKey: 'turmas/t1/atividades/a1/alunos/u1/id-trabalho.pdf',
        signedUrl: 'https://storage.supabase.co/upload-assinado',
        token: 'token-upload-123',
      });
    });

    it('respeita o bucket customizado quando SUPABASE_STORAGE_BUCKET está definida', async () => {
      configurarCredenciaisStorage('  bucket-customizado  ');
      createSignedUploadUrlMock.mockResolvedValueOnce({
        data: {
          path: 'chave/arquivo.pdf',
          signedUrl: 'https://storage.supabase.co/custom-upload',
          token: 'tok-custom',
        },
        error: null,
      });

      const { criarUrlUploadAssinada } = await carregarProvider();
      await criarUrlUploadAssinada('chave/arquivo.pdf');

      expect(fromMock).toHaveBeenCalledWith('bucket-customizado');
    });

    it('lança DomainError (STORAGE_ERROR, 502) quando o Supabase retorna erro', async () => {
      configurarCredenciaisStorage();
      createSignedUploadUrlMock.mockResolvedValueOnce({
        data: null,
        error: { message: 'Bucket indisponível' },
      });

      const { criarUrlUploadAssinada, DomainError } = await carregarProvider();
      const erro = await criarUrlUploadAssinada('chave/arquivo.pdf').catch(
        (cause: unknown) => cause
      );

      expect(erro).toBeInstanceOf(DomainError);
      expect(erro).toMatchObject({
        code: 'STORAGE_ERROR',
        statusCode: 502,
      });
    });

    it('lança DomainError (STORAGE_ERROR, 502) quando o Supabase retorna data nulo sem erro', async () => {
      configurarCredenciaisStorage();
      createSignedUploadUrlMock.mockResolvedValueOnce({
        data: null,
        error: null,
      });

      const { criarUrlUploadAssinada, DomainError } = await carregarProvider();
      const erro = await criarUrlUploadAssinada('chave/arquivo.pdf').catch(
        (cause: unknown) => cause
      );

      expect(erro).toBeInstanceOf(DomainError);
      expect(erro).toMatchObject({
        code: 'STORAGE_ERROR',
        statusCode: 502,
      });
    });
  });

  describe('criarUrlDownloadAssinada', () => {
    it('usa TTL padrão de 300s quando expiresInSeconds não é informado', async () => {
      configurarCredenciaisStorage();
      createSignedUrlMock.mockResolvedValueOnce({
        data: { signedUrl: 'https://storage.supabase.co/download-300' },
        error: null,
      });

      const { criarUrlDownloadAssinada } = await carregarProvider();
      const url = await criarUrlDownloadAssinada('turmas/t1/doc.pdf');

      expect(fromMock).toHaveBeenCalledWith('entregaveis');
      expect(createSignedUrlMock).toHaveBeenCalledWith('turmas/t1/doc.pdf', 300);
      expect(url).toBe('https://storage.supabase.co/download-300');
    });

    it('aplica clamp no TTL entre mínimo de 30s e máximo de 3600s', async () => {
      configurarCredenciaisStorage();
      createSignedUrlMock
        .mockResolvedValueOnce({
          data: { signedUrl: 'https://storage.supabase.co/download-min' },
          error: null,
        })
        .mockResolvedValueOnce({
          data: { signedUrl: 'https://storage.supabase.co/download-max' },
          error: null,
        });

      const { criarUrlDownloadAssinada } = await carregarProvider();

      const urlMin = await criarUrlDownloadAssinada('turmas/t1/doc.pdf', 10);
      const urlMax = await criarUrlDownloadAssinada('turmas/t1/doc.pdf', 9999);

      expect(createSignedUrlMock).toHaveBeenNthCalledWith(1, 'turmas/t1/doc.pdf', 30);
      expect(createSignedUrlMock).toHaveBeenNthCalledWith(2, 'turmas/t1/doc.pdf', 3600);
      expect(urlMin).toBe('https://storage.supabase.co/download-min');
      expect(urlMax).toBe('https://storage.supabase.co/download-max');
    });

    it('lança DomainError (STORAGE_ERROR, 502) em falha do provedor ou ausência de signedUrl', async () => {
      configurarCredenciaisStorage();
      createSignedUrlMock
        .mockResolvedValueOnce({
          data: null,
          error: { message: 'Objeto não encontrado' },
        })
        .mockResolvedValueOnce({
          data: { signedUrl: '' },
          error: null,
        });

      const { criarUrlDownloadAssinada, DomainError } = await carregarProvider();

      const erroProvedor = await criarUrlDownloadAssinada('turmas/t1/doc.pdf').catch(
        (cause: unknown) => cause
      );
      expect(erroProvedor).toBeInstanceOf(DomainError);
      expect(erroProvedor).toMatchObject({
        code: 'STORAGE_ERROR',
        statusCode: 502,
      });

      const erroSemUrl = await criarUrlDownloadAssinada('turmas/t1/doc.pdf').catch(
        (cause: unknown) => cause
      );
      expect(erroSemUrl).toBeInstanceOf(DomainError);
      expect(erroSemUrl).toMatchObject({
        code: 'STORAGE_ERROR',
        statusCode: 502,
      });
    });
  });

  describe('removerArquivoStorage', () => {
    it('chama .remove([storageKey]) no bucket correto e resolve sem erro no caminho feliz', async () => {
      configurarCredenciaisStorage('entregaveis-privados');
      removeMock.mockResolvedValueOnce({ error: null });

      const { removerArquivoStorage } = await carregarProvider();

      await expect(
        removerArquivoStorage('turmas/t1/atividades/a1/alunos/u1/arq.pdf')
      ).resolves.toBeUndefined();

      expect(fromMock).toHaveBeenCalledWith('entregaveis-privados');
      expect(removeMock).toHaveBeenCalledWith([
        'turmas/t1/atividades/a1/alunos/u1/arq.pdf',
      ]);
    });

    it('lança DomainError (STORAGE_ERROR, 502) quando o Supabase retorna erro', async () => {
      configurarCredenciaisStorage();
      removeMock.mockResolvedValueOnce({
        error: { message: 'Permissão negada no storage' },
      });

      const { removerArquivoStorage, DomainError } = await carregarProvider();
      const erro = await removerArquivoStorage('turmas/t1/arq.pdf').catch(
        (cause: unknown) => cause
      );

      expect(erro).toBeInstanceOf(DomainError);
      expect(erro).toMatchObject({
        code: 'STORAGE_ERROR',
        statusCode: 502,
      });
    });
  });
});
