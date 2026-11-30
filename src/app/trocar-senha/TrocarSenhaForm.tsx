'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { SessionActor } from '@/src/core/auth';
import { Alert, Button, Input } from '@/src/components/ui';
import { ApiClientError, apiRequest } from '@/src/lib/api-client';
import { obterRotaInicialPorRole } from '@/src/lib/proxy-policy';
import { trocarPropriaSenhaSchema } from '@/src/modules/usuarios/schema';

interface FieldErrors {
  novaSenha?: string;
  confirmarNovaSenha?: string;
}

export function TrocarSenhaForm() {
  const router = useRouter();
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmarNovaSenha, setConfirmarNovaSenha] = useState('');
  const [mostrarNovaSenha, setMostrarNovaSenha] = useState(false);
  const [mostrarConfirmacao, setMostrarConfirmacao] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [errosCampo, setErrosCampo] = useState<FieldErrors>({});

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErroGeral(null);

    const novosErros: FieldErrors = {};
    const parsed = trocarPropriaSenhaSchema.safeParse({ novaSenha });

    if (!parsed.success) {
      novosErros.novaSenha =
        parsed.error.issues[0]?.message ?? 'A nova senha deve ter no mínimo 8 caracteres.';
    }

    if (!confirmarNovaSenha) {
      novosErros.confirmarNovaSenha = 'Confirme a nova senha.';
    } else if (confirmarNovaSenha !== novaSenha) {
      novosErros.confirmarNovaSenha = 'As senhas informadas não conferem.';
    }

    if (novosErros.novaSenha || novosErros.confirmarNovaSenha) {
      setErrosCampo(novosErros);
      return;
    }

    setErrosCampo({});
    setEnviando(true);

    try {
      await apiRequest<{ sucesso: boolean }>('/api/v1/auth/trocar-senha', {
        method: 'POST',
        body: { novaSenha },
      });

      const actor = await apiRequest<SessionActor>('/api/v1/auth/me');
      const destino = obterRotaInicialPorRole(actor.role);

      router.replace(destino);
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErroGeral(error.message);
      } else {
        setErroGeral(
          'Não foi possível atualizar sua senha. Verifique sua conexão e tente novamente.'
        );
      }
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <Alert variant="info" title="Requisitos da nova senha">
        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-zinc-600">
          <li>Deve ter entre 8 e 128 caracteres.</li>
          <li>Escolha uma senha diferente da senha temporária recebida.</li>
        </ul>
      </Alert>

      {erroGeral && <Alert variant="error">{erroGeral}</Alert>}

      <Input
        label="Nova senha"
        name="novaSenha"
        type={mostrarNovaSenha ? 'text' : 'password'}
        autoComplete="new-password"
        autoFocus
        placeholder="Mínimo de 8 caracteres"
        value={novaSenha}
        onChange={(event) => {
          setNovaSenha(event.target.value);
          if (errosCampo.novaSenha) {
            setErrosCampo((prev) => ({ ...prev, novaSenha: undefined }));
          }
        }}
        error={errosCampo.novaSenha}
        disabled={enviando}
        endAdornment={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setMostrarNovaSenha((prev) => !prev)}
            aria-label={mostrarNovaSenha ? 'Ocultar nova senha' : 'Mostrar nova senha'}
            className="h-7 px-2 text-xs text-zinc-600"
            disabled={enviando}
          >
            {mostrarNovaSenha ? 'Ocultar' : 'Mostrar'}
          </Button>
        }
      />

      <Input
        label="Confirmar nova senha"
        name="confirmarNovaSenha"
        type={mostrarConfirmacao ? 'text' : 'password'}
        autoComplete="new-password"
        placeholder="Digite a nova senha novamente"
        value={confirmarNovaSenha}
        onChange={(event) => {
          setConfirmarNovaSenha(event.target.value);
          if (errosCampo.confirmarNovaSenha) {
            setErrosCampo((prev) => ({ ...prev, confirmarNovaSenha: undefined }));
          }
        }}
        error={errosCampo.confirmarNovaSenha}
        disabled={enviando}
        endAdornment={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setMostrarConfirmacao((prev) => !prev)}
            aria-label={
              mostrarConfirmacao
                ? 'Ocultar confirmação de senha'
                : 'Mostrar confirmação de senha'
            }
            className="h-7 px-2 text-xs text-zinc-600"
            disabled={enviando}
          >
            {mostrarConfirmacao ? 'Ocultar' : 'Mostrar'}
          </Button>
        }
      />

      <Button type="submit" fullWidth loading={enviando}>
        {enviando ? 'Salvando senha...' : 'Definir nova senha e continuar'}
      </Button>
    </form>
  );
}
