import { NextResponse } from 'next/server';
import { type RouteContext, withApiHandler } from '@/src/lib/http';
import { obterSessionActor } from '@/src/lib/session';
import { obterMinhaSubmissao } from '@/src/modules/submissoes/service';

export const GET = withApiHandler(
  async (_request, context: RouteContext<{ id: string }>) => {
    const actor = await obterSessionActor();
    const { id } = await context.params;
    const submissao = await obterMinhaSubmissao(actor, id);

    return NextResponse.json({ data: submissao }, { status: 200 });
  }
);
