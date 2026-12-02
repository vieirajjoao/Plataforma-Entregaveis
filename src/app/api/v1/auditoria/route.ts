import { NextResponse } from 'next/server';
import { ValidationError } from '@/src/core/auth';
import { withApiHandler } from '@/src/lib/http';
import { obterSessionActor } from '@/src/lib/session';
import { listarLogsAuditoria } from '@/src/modules/auditoria/service';

export const GET = withApiHandler(async (request) => {
  const actor = await obterSessionActor();
  const { searchParams } = new URL(request.url);
  const limiteParam = searchParams.get('limite');

  if (limiteParam === null) {
    const logs = await listarLogsAuditoria(actor);
    return NextResponse.json({ data: logs }, { status: 200 });
  }

  if (!/^\d+$/.test(limiteParam)) {
    throw new ValidationError('O parâmetro limite deve ser um número inteiro positivo.');
  }

  const limite = Number(limiteParam);
  if (!Number.isSafeInteger(limite) || limite <= 0) {
    throw new ValidationError('O parâmetro limite deve ser um número inteiro positivo.');
  }

  const logs = await listarLogsAuditoria(actor, limite);
  return NextResponse.json({ data: logs }, { status: 200 });
});
