import { describe, expect, it, vi } from 'vitest';
import { ForbiddenError, NotFoundError, type SessionActor } from '@/src/core/auth';

vi.mock('@/src/lib/session', () => ({
  obterSessionActor: vi.fn(),
}));

vi.mock('@/src/modules/submissoes/service', () => ({
  obterUrlDownloadAnexo: vi.fn(),
}));

import { obterSessionActor } from '@/src/lib/session';
import { obterUrlDownloadAnexo } from '@/src/modules/submissoes/service';
import { GET } from './route';

const ALUNO_ACTOR: SessionActor = {
  id: '11111111-1111-4111-8111-111111111111',
  authUserId: '22222222-2222-4222-8222-222222222222',
  nome: 'Aluno Teste',
  role: 'aluno',
  ativo: true,
  precisaTrocarSenha: false,
};

const ANEXO_ID = '44444444-4444-4444-8444-444444444444';

describe('GET /api/v1/anexos/[id]/download', () => {
  it('extrai id de context.params e retorna 200 com { data }', async () => {
    const resultado = {
      anexoId: ANEXO_ID,
      nomeOriginal: 'relatorio.pdf',
      mimeType: 'application/pdf',
      tamanhoBytes: 4096,
      downloadUrl: 'https://storage.local/signed/relatorio.pdf',
    };

    vi.mocked(obterSessionActor).mockResolvedValue(ALUNO_ACTOR);
    vi.mocked(obterUrlDownloadAnexo).mockResolvedValue(resultado);

    const response = await GET(
      new Request(`http://localhost/api/v1/anexos/${ANEXO_ID}/download`),
      { params: Promise.resolve({ id: ANEXO_ID }) }
    );

    expect(response.status).toBe(200);
    expect(obterUrlDownloadAnexo).toHaveBeenCalledWith(ALUNO_ACTOR, ANEXO_ID);
    expect(await response.json()).toEqual({ data: resultado });
  });

  it('traduz ForbiddenError para 403', async () => {
    vi.mocked(obterSessionActor).mockResolvedValue(ALUNO_ACTOR);
    vi.mocked(obterUrlDownloadAnexo).mockRejectedValue(
      new ForbiddenError('Você não tem permissão para acessar este arquivo.')
    );

    const response = await GET(
      new Request(`http://localhost/api/v1/anexos/${ANEXO_ID}/download`),
      { params: Promise.resolve({ id: ANEXO_ID }) }
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: {
        code: 'FORBIDDEN',
        message: 'Você não tem permissão para acessar este arquivo.',
      },
    });
  });

  it('traduz NotFoundError para 404', async () => {
    vi.mocked(obterSessionActor).mockResolvedValue(ALUNO_ACTOR);
    vi.mocked(obterUrlDownloadAnexo).mockRejectedValue(new NotFoundError('Anexo não encontrado.'));

    const response = await GET(
      new Request(`http://localhost/api/v1/anexos/${ANEXO_ID}/download`),
      { params: Promise.resolve({ id: ANEXO_ID }) }
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'Anexo não encontrado.',
      },
    });
  });
});
