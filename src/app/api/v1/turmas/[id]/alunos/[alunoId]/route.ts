import { NextResponse } from 'next/server';
import { lerJsonBody, type RouteContext, withApiHandler } from '@/src/lib/http';
import { obterSessionActor } from '@/src/lib/session';
import { alterarStatusMatricula } from '@/src/modules/matriculas/service';

export const PATCH = withApiHandler(
  async (request, context: RouteContext<{ id: string; alunoId: string }>) => {
    const actor = await obterSessionActor();
    const { id, alunoId } = await context.params;
    const body = await lerJsonBody(request);
    const bodyObj =
      typeof body === 'object' && body !== null && !Array.isArray(body)
        ? (body as Record<string, unknown>)
        : {};
    const matricula = await alterarStatusMatricula(actor, { ...bodyObj, turmaId: id, alunoId });

    return NextResponse.json({ data: matricula }, { status: 200 });
  }
);
