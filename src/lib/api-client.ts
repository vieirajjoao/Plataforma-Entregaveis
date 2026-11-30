export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
  }
}

interface ApiSuccessPayload<T> {
  data: T;
}

interface ApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
  };
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    signal?: AbortSignal;
  } = {}
): Promise<T> {
  const { method = 'GET', body, signal } = options;

  const response = await fetch(path, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
    signal,
  });

  const payload = (await response.json().catch(() => null)) as
    | ApiSuccessPayload<T>
    | ApiErrorPayload
    | null;

  if (!response.ok) {
    const errorInfo = payload && 'error' in payload ? payload.error : undefined;
    throw new ApiClientError(
      response.status,
      errorInfo?.code ?? 'REQUEST_FAILED',
      errorInfo?.message ?? 'Não foi possível concluir a solicitação. Tente novamente.'
    );
  }

  if (!payload || !('data' in payload)) {
    throw new ApiClientError(
      response.status,
      'INVALID_RESPONSE',
      'Resposta inesperada do servidor.'
    );
  }

  return payload.data;
}