import { NextResponse } from 'next/server';
import { DomainError } from '@/src/core/auth';
import { lerJsonBody, withApiHandler } from '@/src/lib/http';
import { solicitarRecuperacaoSenha } from '@/src/modules/usuarios/service';

export const POST = withApiHandler(async (request) => {
  const body = await lerJsonBody(request);
  const appBaseUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    (process.env.NODE_ENV !== 'production' ? new URL(request.url).origin : '');

  if (!appBaseUrl) {
    throw new DomainError(
      'NEXT_PUBLIC_APP_URL não configurada em produção.',
      'APP_CONFIG_ERROR',
      500
    );
  }

  const resultado = await solicitarRecuperacaoSenha(body, appBaseUrl);
  return NextResponse.json({ data: resultado }, { status: 200 });
});