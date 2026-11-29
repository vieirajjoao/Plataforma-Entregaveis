import { NextResponse } from 'next/server';
import { lerJsonBody, type RouteContext, withApiHandler } from '@/src/lib/http';
import { obterSessionActor } from '@/src/lib/session';
import { criarAtividade, listarAtividadesDaTurma } from '@/src/modules/atividades/service';

export const GET = withApiHandler(
  async (_request, context: RouteContext<{ id: string }>) => {
    const actor = await obterSessionActor();
    const { id } = await context.params;
    const atividades = await listarAtividadesDaTurma(actor, id);

    return NextResponse.json({ data: atividades }, { status: 200 });
  }
);

export const POST = withApiHandler(
  async (request, context: RouteContext<{ id: string }>) => {
    const actor = await obterSessionActor();
    const { id } = await context.params;
    const body = await lerJsonBody(request);
    const bodyObj =
      typeof body === 'object' && body !== null && !Array.isArray(body)
        ? (body as Record<string, unknown>)
        : {};
    const atividade = await criarAtividade(actor, { ...bodyObj, turmaId: id });

    return NextResponse.json({ data: atividade }, { status: 201 });
  }
);
