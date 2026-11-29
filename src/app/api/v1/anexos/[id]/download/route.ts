import { NextResponse } from 'next/server';
import { type RouteContext, withApiHandler } from '@/src/lib/http';
import { obterSessionActor } from '@/src/lib/session';
import { obterUrlDownloadAnexo } from '@/src/modules/submissoes/service';

export const GET = withApiHandler(
  async (_request, context: RouteContext<{ id: string }>) => {
    const actor = await obterSessionActor();
    const { id } = await context.params;
    const resultado = await obterUrlDownloadAnexo(actor, id);

    return NextResponse.json({ data: resultado }, { status: 200 });
  }
);