import { describe, expect, it, vi } from 'vitest';

const signOutMock = vi.fn();

vi.mock('@/src/lib/session', () => ({
  createSupabaseServerClient: vi.fn(async () => ({
    auth: {
      signOut: signOutMock,
    },
  })),
}));

import { POST } from './route';

describe('POST /api/v1/auth/logout', () => {
  it('chama supabase.auth.signOut e retorna 200 com { data: { ok: true } }', async () => {
    signOutMock.mockResolvedValue({ error: null });

    const response = await POST(
      new Request('http://localhost/api/v1/auth/logout', { method: 'POST' }),
      undefined
    );

    expect(response.status).toBe(200);
    expect(signOutMock).toHaveBeenCalledOnce();
    expect(await response.json()).toEqual({ data: { ok: true } });
  });
});
