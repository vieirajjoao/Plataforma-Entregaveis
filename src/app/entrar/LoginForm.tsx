'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { SessionActor } from '@/src/core/auth';
import { Alert, Button, Input } from '@/src/components/ui';
import { ApiClientError, apiRequest } from '@/src/lib/api-client';
import { obterRotaInicialPorRole } from '@/src/lib/proxy-policy';
import { loginSchema } from '@/src/modules/usuarios/schema';

interface LoginFormProps {
  senhaRedefinida?: boolean;
}

interface FieldErrors {
  identificador?: string;
  senha?: string;
}

export function LoginForm({ senhaRedefinida = false }: LoginFormProps) {
  const router = useRouter();
  const [identificador, setIdentificador] = useState('');
  const [senha, setSenha] = useState('');
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [errosCampo, setErrosCampo] = useState<FieldErrors>({});

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErroGeral(null);

    const parsed = loginSchema.safeParse({ identificador, senha });
    if (!parsed.success) {
      const novosErros: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const campo = issue.path[0];
        if (campo === 'identificador' && !novosErros.identificador) {
          novosErros.identificador = issue.message;
        } else if (campo === 'senha' && !novosErros.senha) {
          novosErros.senha = issue.message;
        }
      }
      setErrosCampo(novosErros);
      return;
    }

    setErrosCampo({});
    setEnviando(true);

    try {
      const actor = await apiRequest<SessionActor>('/api/v1/auth/login', {
        method: 'POST',
        body: parsed.data,
      });

      const destino = actor.precisaTrocarSenha
        ? '/trocar-senha'
        : obterRotaInicialPorRole(actor.role);

      router.replace(destino);
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErroGeral(error.message);
      } else {
        setErroGeral(
          'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.'
        );
      }
      setEnviando(false);
    }
  }

  return (
    <form method="post" onSubmit={handleSubmit} noValidate className="space-y-4">
      {senhaRedefinida && !erroGeral && (
        <Alert variant="success">
          Sua senha foi redefinida com sucesso. Entre usando a nova senha.
        </Alert>
      )}

      {erroGeral && <Alert variant="error">{erroGeral}</Alert>}

      <Input
        label="E-mail ou login"
        name="identificador"
        type="text"
        autoComplete="username"
        autoFocus
        placeholder="nome@escola.edu.br ou seu.login"
        hint="Professores e coordenação entram com e-mail; alunos usam o login fornecido pela escola."
        value={identificador}
        onChange={(event) => {
          setIdentificador(event.target.value);
          if (errosCampo.identificador) {
            setErrosCampo((prev) => ({ ...prev, identificador: undefined }));
          }
        }}
        error={errosCampo.identificador}
        disabled={enviando}
      />

      <div className="space-y-2">
        <Input
          label="Senha"
          name="senha"
          type={mostrarSenha ? 'text' : 'password'}
          autoComplete="current-password"
          placeholder="Digite sua senha"
          value={senha}
          onChange={(event) => {
            setSenha(event.target.value);
            if (errosCampo.senha) {
              setErrosCampo((prev) => ({ ...prev, senha: undefined }));
            }
          }}
          error={errosCampo.senha}
          disabled={enviando}
          endAdornment={
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setMostrarSenha((prev) => !prev)}
              aria-label={mostrarSenha ? 'Ocultar senha' : 'Mostrar senha'}
              className="h-7 px-2 text-xs text-zinc-600"
              disabled={enviando}
            >
              {mostrarSenha ? 'Ocultar' : 'Mostrar'}
            </Button>
          }
        />

        <div className="flex justify-end">
          <Link
            href="/recuperar-senha"
            className="text-xs font-medium text-zinc-600 underline-offset-4 transition-colors hover:text-zinc-900 hover:underline"
          >
            Esqueci minha senha
          </Link>
        </div>
      </div>

      <Button type="submit" fullWidth loading={enviando}>
        {enviando ? 'Entrando...' : 'Entrar'}
      </Button>
    </form>
  );
}
