import { NextResponse } from 'next/server';
import { lerJsonBody, type RouteContext, withApiHandler } from '@/src/lib/http';
import { obterSessionActor } from '@/src/lib/session';
import { registrarAnexoNaSubmissao } from '@/src/modules/submissoes/service';

export const POST = withApiHandler(
  async (request, context: RouteContext<{ id: string }>) => {
    const actor = await obterSessionActor();
    const { id } = await context.params;
    const body = await lerJsonBody(request);
    const bodyObj =
      typeof body === 'object' && body !== null && !Array.isArray(body)
        ? (body as Record<string, unknown>)
        : {};
    const anexo = await registrarAnexoNaSubmissao(actor, { ...bodyObj, submissaoId: id });

    return NextResponse.json({ data: anexo }, { status: 201 });
  }
);
