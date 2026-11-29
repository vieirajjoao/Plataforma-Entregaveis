import { NextResponse } from 'next/server';
import { lerJsonBody, type RouteContext, withApiHandler } from '@/src/lib/http';
import { obterSessionActor } from '@/src/lib/session';
import { alterarStatusUsuario } from '@/src/modules/usuarios/service';

export const PATCH = withApiHandler(
  async (request, context: RouteContext<{ id: string }>) => {
    const actor = await obterSessionActor();
    const { id } = await context.params;
    const body = await lerJsonBody(request);
    const bodyObj =
      typeof body === 'object' && body !== null && !Array.isArray(body)
        ? (body as Record<string, unknown>)
        : {};
    const resultado = await alterarStatusUsuario(actor, { ...bodyObj, usuarioId: id });

    return NextResponse.json({ data: resultado }, { status: 200 });
  }
);
