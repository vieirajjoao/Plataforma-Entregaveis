'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AuthShell } from '@/src/components/layout/AuthShell';
import { Alert, Button, Input } from '@/src/components/ui';
import { apiRequest } from '@/src/lib/api-client';
import { createSupabaseBrowserClient } from '@/src/lib/supabase-browser';
import { trocarPropriaSenhaSchema } from '@/src/modules/usuarios/schema';

type EstadoSessao = 'validando' | 'pronta' | 'invalido';

interface FieldErrors {
  novaSenha?: string;
  confirmarNovaSenha?: string;
}

function traduzirErroAtualizacaoSenha(mensagem?: string): string {
  const texto = (mensagem ?? '').toLowerCase();

  if (texto.includes('different from the old password') || texto.includes('same_password')) {
    return 'A nova senha deve ser diferente da senha anterior.';
  }

  if (
    texto.includes('session') ||
    texto.includes('expired') ||
    texto.includes('token') ||
    texto.includes('unauthorized')
  ) {
    return 'O link de redefinição expirou. Solicite um novo link para continuar.';
  }

  if (texto.includes('weak') || texto.includes('at least') || texto.includes('password')) {
    return 'A senha informada não atende aos requisitos mínimos de segurança.';
  }

  return 'Não foi possível redefinir sua senha. Tente novamente ou solicite um novo link.';
}

export default function RedefinirSenhaPage() {
  const router = useRouter();
  const [estadoSessao, setEstadoSessao] = useState<EstadoSessao>('validando');
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmarNovaSenha, setConfirmarNovaSenha] = useState('');
  const [mostrarNovaSenha, setMostrarNovaSenha] = useState(false);
  const [mostrarConfirmacao, setMostrarConfirmacao] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [errosCampo, setErrosCampo] = useState<FieldErrors>({});

  useEffect(() => {
    let ativo = true;
    let cancelarEscuta: (() => void) | undefined;

    async function validarLinkRecuperacao() {
      let supabase;
      try {
        supabase = createSupabaseBrowserClient();
      } catch {
        if (ativo) {
          setEstadoSessao('invalido');
        }
        return;
      }

      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange((event, session) => {
        if (!ativo) return;
        if ((event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') && session) {
          setEstadoSessao('pronta');
        }
      });

      cancelarEscuta = () => subscription.unsubscribe();

      try {
        const searchParams = new URLSearchParams(window.location.search);
        const hashBruto = window.location.hash.startsWith('#')
          ? window.location.hash.slice(1)
          : window.location.hash;
        const hashParams = new URLSearchParams(hashBruto);

        const erroNaUrl = searchParams.get('error') || hashParams.get('error');
        if (erroNaUrl) {
          window.history.replaceState(null, '', window.location.pathname);
          if (ativo) {
            setEstadoSessao('invalido');
          }
          return;
        }

        const code = searchParams.get('code');
        if (code) {
          const { data, error } = await supabase.auth.exchangeCodeForSession(code);
          window.history.replaceState(null, '', window.location.pathname);

          if (!ativo) return;

          if (!error && data.session) {
            setEstadoSessao('pronta');
            return;
          }

          // Fallback para execuções duplicadas em desenvolvimento (Strict Mode) ou sessão já ativa.
          const sessaoExistente = await supabase.auth.getSession();
          if (!ativo) return;
          setEstadoSessao(sessaoExistente.data.session ? 'pronta' : 'invalido');
          return;
        }

        const accessToken = hashParams.get('access_token');
        const refreshToken = hashParams.get('refresh_token');
        if (accessToken && refreshToken) {
          const { data, error } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          window.history.replaceState(
            null,
            '',
            `${window.location.pathname}${window.location.search}`
          );

          if (!ativo) return;
          setEstadoSessao(!error && data.session ? 'pronta' : 'invalido');
          return;
        }

        const { data, error } = await supabase.auth.getSession();
        if (!ativo) return;
        setEstadoSessao(!error && data.session ? 'pronta' : 'invalido');
      } catch {
        if (ativo) {
          setEstadoSessao('invalido');
        }
      }
    }

    void validarLinkRecuperacao();

    return () => {
      ativo = false;
      cancelarEscuta?.();
    };
  }, []);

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
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.updateUser({
        password: novaSenha,
      });

      if (error) {
        setErroGeral(traduzirErroAtualizacaoSenha(error.message));
        setEnviando(false);
        return;
      }

      try {
        await apiRequest<{ ok: boolean }>('/api/v1/auth/logout', {
          method: 'POST',
        });
      } catch {
        // Não bloqueia a conclusão caso o encerramento da sessão temporária falhe.
      }

      router.replace('/entrar?redefinida=1');
      router.refresh();
    } catch {
      setErroGeral(
        'Não foi possível concluir a redefinição de senha. Tente novamente em instantes.'
      );
      setEnviando(false);
    }
  }

  return (
    <AuthShell
      title="Redefinir senha"
      description="Escolha uma nova senha para voltar a acessar sua conta."
      footer={
        <div className="text-center">
          <Link
            href="/entrar"
            className="text-sm font-medium text-zinc-600 underline-offset-4 transition-colors hover:text-zinc-900 hover:underline"
          >
            Voltar para a tela de entrada
          </Link>
        </div>
      }
    >
      {estadoSessao === 'validando' && (
        <div
          role="status"
          className="flex flex-col items-center gap-3 py-6 text-center text-sm text-zinc-600"
        >
          <span
            aria-hidden="true"
            className="h-5 w-5 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-900"
          />
          <p>Validando link de redefinição...</p>
        </div>
      )}

      {estadoSessao === 'invalido' && (
        <div className="space-y-4">
          <Alert variant="error" title="Link inválido ou expirado">
            Não foi possível validar sua solicitação de redefinição. Solicite um novo link para
            definir uma nova senha.
          </Alert>

          <Link
            href="/recuperar-senha"
            className="inline-flex h-10 w-full items-center justify-center rounded-lg border border-zinc-900 bg-zinc-900 px-4 text-sm font-medium text-white transition-colors hover:bg-zinc-800"
          >
            Solicitar novo link
          </Link>
        </div>
      )}

      {estadoSessao === 'pronta' && (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <Alert variant="info">
            Use uma senha com no mínimo 8 caracteres e fácil de lembrar apenas para você.
          </Alert>

          {erroGeral && <Alert variant="error">{erroGeral}</Alert>}

          <Input
            label="Nova senha"
            name="novaSenha"
            type={mostrarNovaSenha ? 'text' : 'password'}
            autoComplete="new-password"
            autoFocus
            placeholder="Mínimo de 8 caracteres"
            hint="A senha deve conter entre 8 e 128 caracteres."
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
            {enviando ? 'Salvando nova senha...' : 'Salvar nova senha'}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
