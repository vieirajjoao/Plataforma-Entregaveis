'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Alert, Button, Input } from '@/src/components/ui';
import { ApiClientError, apiRequest } from '@/src/lib/api-client';
import { recuperarSenhaSchema } from '@/src/modules/usuarios/schema';

interface RecuperarSenhaResponse {
  message: string;
}

export function RecuperarSenhaForm() {
  const [email, setEmail] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erroCampo, setErroCampo] = useState<string | undefined>(undefined);
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [mensagemSucesso, setMensagemSucesso] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErroGeral(null);

    const parsed = recuperarSenhaSchema.safeParse({ email });
    if (!parsed.success) {
      setErroCampo(parsed.error.issues[0]?.message ?? 'Informe um e-mail válido.');
      return;
    }

    setErroCampo(undefined);
    setEnviando(true);

    try {
      const resultado = await apiRequest<RecuperarSenhaResponse>(
        '/api/v1/auth/recuperar-senha',
        {
          method: 'POST',
          body: parsed.data,
        }
      );

      setMensagemSucesso(resultado.message);
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErroGeral(error.message);
      } else {
        setErroGeral(
          'Não foi possível enviar a solicitação. Verifique sua conexão e tente novamente.'
        );
      }
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="space-y-4">
      <Alert variant="info">
        Alunos sem e-mail cadastrado devem solicitar a redefinição de senha diretamente ao
        professor ou à coordenação.
      </Alert>

      {mensagemSucesso ? (
        <div className="space-y-4">
          <Alert variant="success">{mensagemSucesso}</Alert>

          <Link
            href="/entrar"
            className="inline-flex h-10 w-full items-center justify-center rounded-lg border border-zinc-300 bg-white px-4 text-sm font-medium text-zinc-800 transition-colors hover:bg-zinc-50"
          >
            Voltar para entrar
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {erroGeral && <Alert variant="error">{erroGeral}</Alert>}

          <Input
            label="E-mail"
            name="email"
            type="email"
            autoComplete="email"
            autoFocus
            placeholder="nome@escola.edu.br"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              if (erroCampo) {
                setErroCampo(undefined);
              }
            }}
            error={erroCampo}
            disabled={enviando}
          />

          <Button type="submit" fullWidth loading={enviando}>
            {enviando ? 'Enviando instruções...' : 'Enviar instruções'}
          </Button>
        </form>
      )}
    </div>
  );
}
