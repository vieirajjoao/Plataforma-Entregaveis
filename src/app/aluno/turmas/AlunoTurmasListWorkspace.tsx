'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
} from '@/src/components/ui';
import { ApiClientError, apiRequest } from '@/src/lib/api-client';

interface TurmaAlunoItem {
  matriculaId: string;
  turmaId: string;
  nome: string;
  sala: string;
  periodoLetivo: string;
}

function obterMensagemErro(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) {
    return error.message;
  }
  return fallback;
}

export function AlunoTurmasListWorkspace() {
  const [turmas, setTurmas] = useState<TurmaAlunoItem[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [busca, setBusca] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    async function carregar() {
      try {
        const dados = await apiRequest<TurmaAlunoItem[]>('/api/v1/aluno/turmas', {
          signal: controller.signal,
        });
        setTurmas(dados);
        setErro(null);
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setErro(
          obterMensagemErro(
            error,
            'Não foi possível carregar suas turmas. Tente novamente.'
          )
        );
      } finally {
        if (!controller.signal.aborted) {
          setCarregando(false);
        }
      }
    }

    void carregar();

    return () => {
      controller.abort();
    };
  }, []);

  async function recarregar() {
    setCarregando(true);
    setErro(null);

    try {
      const dados = await apiRequest<TurmaAlunoItem[]>('/api/v1/aluno/turmas');
      setTurmas(dados);
    } catch (error) {
      setErro(
        obterMensagemErro(
          error,
          'Não foi possível atualizar suas turmas. Tente novamente.'
        )
      );
    } finally {
      setCarregando(false);
    }
  }

  const turmasFiltradas = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    if (!termo) return turmas;

    return turmas.filter(
      (turma) =>
        turma.nome.toLowerCase().includes(termo) ||
        turma.sala.toLowerCase().includes(termo) ||
        turma.periodoLetivo.toLowerCase().includes(termo)
    );
  }, [turmas, busca]);

  return (
    <section aria-label="Lista de turmas matriculadas" className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-zinc-500">
          {carregando
            ? 'Carregando turmas...'
            : turmas.length === 0
              ? 'Nenhuma turma matriculada no momento'
              : `${turmas.length} ${turmas.length === 1 ? 'turma ativa' : 'turmas ativas'}`}
        </p>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={recarregar}
          loading={carregando}
        >
          Atualizar
        </Button>
      </div>

      {erro && <Alert variant="error">{erro}</Alert>}

      {turmas.length > 0 && (
        <div className="max-w-md">
          <Input
            label="Buscar turma"
            placeholder="Filtrar por nome, sala ou período letivo..."
            value={busca}
            onChange={(event) => setBusca(event.target.value)}
          />
        </div>
      )}

      {carregando && turmas.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-zinc-500">
            Carregando suas turmas...
          </CardContent>
        </Card>
      ) : turmas.length === 0 ? (
        <Card>
          <CardContent className="space-y-2 py-12 text-center">
            <p className="text-sm font-medium text-zinc-900">
              Você ainda não está matriculado em nenhuma turma ativa.
            </p>
            <p className="mx-auto max-w-md text-sm text-zinc-500">
              Caso já devesse visualizar suas turmas, procure seu professor ou a coordenação
              da escola.
            </p>
          </CardContent>
        </Card>
      ) : turmasFiltradas.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <p className="text-sm font-medium text-zinc-900">
              Nenhuma turma encontrada para a busca informada.
            </p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setBusca('')}
            >
              Limpar busca
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {turmasFiltradas.map((turma) => (
            <Link
              key={turma.matriculaId}
              href={`/aluno/turmas/${turma.turmaId}`}
              className="group block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/20"
            >
              <Card className="flex h-full flex-col justify-between transition-colors group-hover:border-zinc-300">
                <CardHeader className="space-y-2 border-b-0 pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <CardTitle
                      as="h2"
                      className="text-base transition-colors group-hover:text-zinc-700"
                    >
                      {turma.nome}
                    </CardTitle>
                    <Badge variant="neutral">{turma.periodoLetivo}</Badge>
                  </div>
                  <CardDescription>Sala {turma.sala}</CardDescription>
                </CardHeader>

                <CardContent className="border-t border-zinc-100 pt-3">
                  <span className="inline-flex h-9 w-full items-center justify-center rounded-lg border border-zinc-300 bg-white px-3 text-sm font-medium text-zinc-800 transition-colors group-hover:bg-zinc-50">
                    Ver turma
                  </span>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
