import { NextResponse } from 'next/server';
import { DomainError, ValidationError } from '@/src/core/auth';

export async function lerJsonBody(request: Request): Promise<unknown> {
    try {
        return await request.json();
    } catch {
        throw new ValidationError('Corpo da requisição JSON inválido ou ausente.');
    }
}

export function respostaErro(err: unknown): NextResponse {
    if (err instanceof DomainError) {
        return NextResponse.json(
            {
                error: {
                    code: err.code,
                    message: err.message,
                },
            },
            { status: err.statusCode }
        );
    }

    console.error('[api:unhandled_error]', err);

    return NextResponse.json(
        {
            error: {
                code: 'INTERNAL_SERVER_ERROR',
                message: 'Erro interno inesperado.',
            },
        },
        { status: 500 }
    );
}

export type RouteContext<TParams extends Record<string, string>> = {
  params: Promise<TParams>;
};

export function withApiHandler<TContext = unknown>(
  handler: (request: Request, context: TContext) => Promise<NextResponse>
): (request: Request, context: TContext) => Promise<NextResponse> {
  return async (request: Request, context: TContext): Promise<NextResponse> => {
    try {
      return await handler(request, context);
    } catch (err) {
      return respostaErro(err);
    }
  };
}