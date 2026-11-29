import { NextResponse } from 'next/server';
import { type RouteContext, withApiHandler } from '@/src/lib/http';
import { obterSessionActor } from '@/src/lib/session';
import { removerAnexoDaSubmissao } from '@/src/modules/submissoes/service';

export const DELETE = withApiHandler(
  async (_request, context: RouteContext<{ id: string }>) => {
    const actor = await obterSessionActor();
    const { id } = await context.params;
    const anexo = await removerAnexoDaSubmissao(actor, id);

    return NextResponse.json({ data: anexo }, { status: 200 });
  }
);
