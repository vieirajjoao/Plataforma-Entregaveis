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

interface AtividadeAlunoItem {
  id: string;
  turmaId: string;
  titulo: string;
  descricao: string;
  dataLimite: string | null;
  permiteAtraso: boolean;
  status: 'rascunho' | 'publicada' | 'encerrada';
}

interface TurmaComAtividades {
  turma: TurmaAlunoItem;
  atividades: AtividadeAlunoItem[];
  erroAtividades: string | null;
}

const formatadorDataHora = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

function formatarPrazo(valor: string | null): string {
  if (!valor) return 'Sem prazo definido';
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return '—';
  return formatadorDataHora.format(data);
}

function obterMensagemErro(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) {
    return error.message;
  }
  return fallback;
}

async function carregarTurmasEAtividades(
  signal?: AbortSignal
): Promise<TurmaComAtividades[]> {
  const turmas = await apiRequest<TurmaAlunoItem[]>('/api/v1/aluno/turmas', { signal });

  return Promise.all(
    turmas.map(async (turma) => {
      try {
        const atividades = await apiRequest<AtividadeAlunoItem[]>(
          `/api/v1/turmas/${turma.turmaId}/atividades`,
          { signal }
        );
        return {
          turma,
          atividades: atividades.filter((item) => item.status !== 'rascunho'),
          erroAtividades: null,
        };
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          throw error;
        }
        return {
          turma,
          atividades: [],
          erroAtividades: obterMensagemErro(
            error,
            'Não foi possível carregar as atividades desta turma.'
          ),
        };
      }
    })
  );
}

export function AlunoTurmasWorkspace() {
  const [blocos, setBlocos] = useState<TurmaComAtividades[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [busca, setBusca] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    async function iniciar() {
      try {
        const resultado = await carregarTurmasEAtividades(controller.signal);
        setBlocos(resultado);
        setErroGeral(null);
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setErroGeral(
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

    void iniciar();

    return () => {
      controller.abort();
    };
  }, []);

  async function recarregar() {
    setCarregando(true);
    setErroGeral(null);

    try {
      const resultado = await carregarTurmasEAtividades();
      setBlocos(resultado);
    } catch (error) {
      setErroGeral(
        obterMensagemErro(
          error,
          'Não foi possível atualizar suas turmas. Tente novamente.'
        )
      );
    } finally {
      setCarregando(false);
    }
  }

  const blocosFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    if (!termo) return blocos;

    return blocos
      .map((bloco) => {
        const turmaCasa =
          bloco.turma.nome.toLowerCase().includes(termo) ||
          bloco.turma.sala.toLowerCase().includes(termo) ||
          bloco.turma.periodoLetivo.toLowerCase().includes(termo);

        if (turmaCasa) {
          return bloco;
        }

        const atividadesFiltradas = bloco.atividades.filter(
          (atividade) =>
            atividade.titulo.toLowerCase().includes(termo) ||
            atividade.descricao.toLowerCase().includes(termo)
        );

        return {
          ...bloco,
          atividades: atividadesFiltradas,
        };
      })
      .filter((bloco) => {
        const turmaCasa =
          bloco.turma.nome.toLowerCase().includes(termo) ||
          bloco.turma.sala.toLowerCase().includes(termo) ||
          bloco.turma.periodoLetivo.toLowerCase().includes(termo);
        return turmaCasa || bloco.atividades.length > 0;
      });
  }, [blocos, busca]);

  const totalAtividades = useMemo(
    () => blocos.reduce((acc, item) => acc + item.atividades.length, 0),
    [blocos]
  );

  return (
    <section aria-label="Turmas e atividades do aluno" className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-zinc-500">
          {carregando
            ? 'Carregando turmas e atividades...'
            : blocos.length === 0
              ? 'Nenhuma matrícula ativa no momento'
              : `${blocos.length} ${blocos.length === 1 ? 'turma' : 'turmas'} · ${totalAtividades} ${totalAtividades === 1 ? 'atividade disponível' : 'atividades disponíveis'}`}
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

      {erroGeral && <Alert variant="error">{erroGeral}</Alert>}

      {blocos.length > 0 && (
        <div className="max-w-md">
          <Input
            label="Buscar"
            placeholder="Filtrar por turma ou atividade..."
            value={busca}
            onChange={(event) => setBusca(event.target.value)}
          />
        </div>
      )}

      {carregando && blocos.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-zinc-500">
            Carregando suas turmas e atividades...
          </CardContent>
        </Card>
      ) : blocos.length === 0 ? (
        <Card>
          <CardContent className="space-y-2 py-12 text-center">
            <p className="text-sm font-medium text-zinc-900">
              Você ainda não está matriculado em nenhuma turma ativa.
            </p>
            <p className="mx-auto max-w-md text-sm text-zinc-500">
              Caso já devesse visualizar suas atividades, entre em contato com o seu
              professor ou com a coordenação da escola.
            </p>
          </CardContent>
        </Card>
      ) : blocosFiltrados.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <p className="text-sm font-medium text-zinc-900">
              Nenhuma turma ou atividade encontrada para essa busca.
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
        <div className="space-y-5">
          {blocosFiltrados.map(({ turma, atividades, erroAtividades }) => (
            <Card key={turma.matriculaId}>
              <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-0.5">
                  <CardTitle as="h2" className="text-base">
                    {turma.nome}
                  </CardTitle>
                  <CardDescription>
                    Sala {turma.sala} · Período {turma.periodoLetivo}
                  </CardDescription>
                </div>
                <Badge variant="neutral">
                  {atividades.length}{' '}
                  {atividades.length === 1 ? 'atividade' : 'atividades'}
                </Badge>
              </CardHeader>

              {erroAtividades ? (
                <CardContent>
                  <Alert variant="error">{erroAtividades}</Alert>
                </CardContent>
              ) : atividades.length === 0 ? (
                <CardContent className="py-8 text-center text-sm text-zinc-500">
                  Nenhuma atividade publicada nesta turma até o momento.
                </CardContent>
              ) : (
                <ul className="divide-y divide-zinc-100">
                  {atividades.map((atividade) => {
                    const encerrada = atividade.status === 'encerrada';
                    return (
                      <li
                        key={atividade.id}
                        className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-semibold text-zinc-900">
                              {atividade.titulo}
                            </h3>
                            <Badge variant={encerrada ? 'neutral' : 'success'}>
                              {encerrada ? 'Encerrada' : 'Publicada'}
                            </Badge>
                          </div>

                          <p className="line-clamp-2 text-sm text-zinc-600">
                            {atividade.descricao}
                          </p>

                          <p className="text-xs text-zinc-500">
                            Prazo: {formatarPrazo(atividade.dataLimite)}
                          </p>
                        </div>

                        <Link
                          href={`/aluno/atividades/${atividade.id}`}
                          className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg border border-zinc-900 bg-zinc-900 px-3.5 text-sm font-medium text-white transition-colors hover:bg-zinc-800"
                        >
                          Abrir atividade
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}
