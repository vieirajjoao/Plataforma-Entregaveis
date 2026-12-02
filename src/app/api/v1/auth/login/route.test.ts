import { describe, expect, it, vi } from 'vitest';
import { DOMINIO_INTERNO_ALUNO } from '@/src/core/auth';
import type { usuarios } from '@/src/core/db/schemas';

const signInWithPasswordMock = vi.fn();
const signOutMock = vi.fn();

vi.mock('@/src/lib/session', () => ({
  createSupabaseServerClient: vi.fn(async () => ({
    auth: {
      signInWithPassword: signInWithPasswordMock,
      signOut: signOutMock,
    },
  })),
}));

vi.mock('@/src/modules/usuarios/repository', () => ({
  buscarUsuarioPorAuthId: vi.fn(),
}));

import { buscarUsuarioPorAuthId } from '@/src/modules/usuarios/repository';
import { POST } from './route';

type UsuarioRow = typeof usuarios.$inferSelect;

const AUTH_USER_ID = '11111111-1111-4111-8111-111111111111';
const USUARIO_ID = '22222222-2222-4222-8222-222222222222';

function criarUsuarioRow(overrides: Partial<UsuarioRow> = {}): UsuarioRow {
  const agora = new Date('2026-10-01T12:00:00.000Z');
  return {
    id: USUARIO_ID,
    authUserId: AUTH_USER_ID,
    nome: 'João Silva',
    email: null,
    login: 'joao.silva',
    role: 'aluno',
    precisaTrocarSenha: true,
    ativo: true,
    createdAt: agora,
    updatedAt: agora,
    deletedAt: null,
    ...overrides,
  };
}

function criarRequisicaoJson(body: unknown): Request {
  return new Request('http://localhost/api/v1/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('POST /api/v1/auth/login', () => {
  it('retorna 400 para payload inválido ou JSON malformado', async () => {
    const reqMalformada = new Request('http://localhost/api/v1/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{json-invalido',
    });

    const respMalformada = await POST(reqMalformada, undefined);
    expect(respMalformada.status).toBe(400);
    expect(await respMalformada.json()).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Corpo da requisição JSON inválido ou ausente.',
      },
    });

    const respInvalida = await POST(
      criarRequisicaoJson({ identificador: 'ab', senha: '' }),
      undefined
    );
    expect(respInvalida.status).toBe(400);
    expect(await respInvalida.json()).toMatchObject({
      error: { code: 'VALIDATION_ERROR' },
    });
    expect(signInWithPasswordMock).not.toHaveBeenCalled();
  });

  it('retorna 401 quando signInWithPassword falha', async () => {
    signInWithPasswordMock.mockResolvedValue({
      data: { user: null },
      error: { message: 'Invalid login credentials' },
    });

    const response = await POST(
      criarRequisicaoJson({ identificador: 'prof@escola.edu.br', senha: 'errada' }),
      undefined
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: {
        code: 'UNAUTHORIZED',
        message: 'Credenciais inválidas.',
      },
    });
    expect(buscarUsuarioPorAuthId).not.toHaveBeenCalled();
  });

  it('resolve login de aluno sem @ para o domínio interno ao chamar signInWithPassword', async () => {
    const usuario = criarUsuarioRow();
    signInWithPasswordMock.mockResolvedValue({
      data: { user: { id: AUTH_USER_ID } },
      error: null,
    });
    vi.mocked(buscarUsuarioPorAuthId).mockResolvedValue(usuario);

    const response = await POST(
      criarRequisicaoJson({ identificador: '  Joao.Silva  ', senha: 'SenhaTemp@123' }),
      undefined
    );

    expect(response.status).toBe(200);
    expect(signInWithPasswordMock).toHaveBeenCalledWith({
      email: `joao.silva@${DOMINIO_INTERNO_ALUNO}`,
      password: 'SenhaTemp@123',
    });
  });

  it('chama signOut e retorna 401 quando usuário não existe em public.usuarios', async () => {
    signInWithPasswordMock.mockResolvedValue({
      data: { user: { id: AUTH_USER_ID } },
      error: null,
    });
    vi.mocked(buscarUsuarioPorAuthId).mockResolvedValue(null);
    signOutMock.mockResolvedValue({ error: null });

    const response = await POST(
      criarRequisicaoJson({ identificador: 'prof@escola.edu.br', senha: 'Senha@123' }),
      undefined
    );

    expect(response.status).toBe(401);
    expect(signOutMock).toHaveBeenCalledOnce();
    expect(await response.json()).toEqual({
      error: {
        code: 'UNAUTHORIZED',
        message: 'Credenciais inválidas.',
      },
    });
  });

  it('chama signOut e retorna 403 quando usuário está inativo', async () => {
    signInWithPasswordMock.mockResolvedValue({
      data: { user: { id: AUTH_USER_ID } },
      error: null,
    });
    vi.mocked(buscarUsuarioPorAuthId).mockResolvedValue(criarUsuarioRow({ ativo: false }));
    signOutMock.mockResolvedValue({ error: null });

    const response = await POST(
      criarRequisicaoJson({ identificador: 'joao.silva', senha: 'Senha@123' }),
      undefined
    );

    expect(response.status).toBe(403);
    expect(signOutMock).toHaveBeenCalledOnce();
    expect(await response.json()).toEqual({
      error: {
        code: 'FORBIDDEN',
        message: 'Sua conta está desativada. Procure a coordenação.',
      },
    });
  });

  it('retorna 200 com { data: SessionActor } no caminho feliz', async () => {
    const usuario = criarUsuarioRow({
      nome: 'Prof. Maria',
      email: 'maria@escola.edu.br',
      login: null,
      role: 'professor',
      precisaTrocarSenha: false,
      ativo: true,
    });
    signInWithPasswordMock.mockResolvedValue({
      data: { user: { id: AUTH_USER_ID } },
      error: null,
    });
    vi.mocked(buscarUsuarioPorAuthId).mockResolvedValue(usuario);

    const response = await POST(
      criarRequisicaoJson({ identificador: 'Maria@Escola.edu.br', senha: 'Senha@123' }),
      undefined
    );

    expect(response.status).toBe(200);
    expect(signOutMock).not.toHaveBeenCalled();
    expect(await response.json()).toEqual({
      data: {
        id: usuario.id,
        authUserId: usuario.authUserId,
        nome: usuario.nome,
        role: usuario.role,
        ativo: usuario.ativo,
        precisaTrocarSenha: usuario.precisaTrocarSenha,
      },
    });
  });
});
