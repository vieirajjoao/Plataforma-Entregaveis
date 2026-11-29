import { NextResponse } from 'next/server';
import { lerJsonBody, type RouteContext, withApiHandler } from '@/src/lib/http';
import { obterSessionActor } from '@/src/lib/session';
import {
  enviarOuEditarSubmissao,
  listarSubmissoesPorAtividade,
} from '@/src/modules/submissoes/service';

export const GET = withApiHandler(
  async (_request, context: RouteContext<{ id: string }>) => {
    const actor = await obterSessionActor();
    const { id } = await context.params;
    const submissoes = await listarSubmissoesPorAtividade(actor, id);

    return NextResponse.json({ data: submissoes }, { status: 200 });
  }
);

export const PUT = withApiHandler(
  async (request, context: RouteContext<{ id: string }>) => {
    const actor = await obterSessionActor();
    const { id } = await context.params;
    const body = await lerJsonBody(request);
    const bodyObj =
      typeof body === 'object' && body !== null && !Array.isArray(body)
        ? (body as Record<string, unknown>)
        : {};
    const submissao = await enviarOuEditarSubmissao(actor, { ...bodyObj, atividadeId: id });

    return NextResponse.json({ data: submissao }, { status: 200 });
  }
);
