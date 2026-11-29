import { NextResponse } from 'next/server';
import { lerJsonBody, type RouteContext, withApiHandler } from '@/src/lib/http';
import { obterSessionActor } from '@/src/lib/session';
import { arquivarAtividade, atualizarAtividade } from '@/src/modules/atividades/service';

export const PATCH = withApiHandler(
  async (request, context: RouteContext<{ id: string }>) => {
    const actor = await obterSessionActor();
    const { id } = await context.params;
    const body = await lerJsonBody(request);
    const bodyObj =
      typeof body === 'object' && body !== null && !Array.isArray(body)
        ? (body as Record<string, unknown>)
        : {};
    const atividade = await atualizarAtividade(actor, { ...bodyObj, atividadeId: id });

    return NextResponse.json({ data: atividade }, { status: 200 });
  }
);

export const DELETE = withApiHandler(
  async (_request, context: RouteContext<{ id: string }>) => {
    const actor = await obterSessionActor();
    const { id } = await context.params;
    const atividade = await arquivarAtividade(actor, id);

    return NextResponse.json({ data: atividade }, { status: 200 });
  }
);
