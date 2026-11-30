'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  Input,
  Select,
} from '@/src/components/ui';
import { ApiClientError, apiRequest } from '@/src/lib/api-client';

interface TurmaAlunoItem {
  matriculaId: string;
  turmaId: string;
  nome: string;
  sala: string;
  periodoLetivo: string;
}

interface AtividadeAlunoApiItem {
  id: string;
  turmaId: string;
  titulo: string;
  descricao: string;
  dataLimite: string | null;
  permiteAtraso: boolean;
  status: 'rascunho' | 'publicada' | 'encerrada';
  publicadaEm?: string | null;
  createdAt: string;
}

interface FeedPostagemItem {
  id: string;
  turmaId: string;
  turmaNome: string;
  turmaSala: string;
  turmaPeriodo: string;
  titulo: string;
  descricao: string;
  dataLimite: string | null;
  status: 'publicada' | 'encerrada';
  dataOrdenacao: string;
}

interface FeedResultado {
  turmas: TurmaAlunoItem[];
  postagens: FeedPostagemItem[];
  turmasComErro: string[];
}

type FiltroStatus = 'todas' | 'publicada' | 'encerrada';

const formatadorDataHora = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

function formatarDataHora(valor: string | null): string {
  if (!valor) return 'Sem prazo definido';
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return '—';
  return formatadorDataHora.format(data);
}

function obterTimestamp(valor: string): number {
  const ts = new Date(valor).getTime();
  return Number.isNaN(ts) ? 0 : ts;
}

function obterMensagemErro(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) {
    return error.message;
  }
  return fallback;
}

async function carregarFeed(signal?: AbortSignal): Promise<FeedResultado> {
  const turmas = await apiRequest<TurmaAlunoItem[]>('/api/v1/aluno/turmas', { signal });

  const turmasComErro: string[] = [];
  const resultadosPorTurma = await Promise.all(
    turmas.map(async (turma) => {
      try {
        const atividades = await apiRequest<AtividadeAlunoApiItem[]>(
          `/api/v1/turmas/${turma.turmaId}/atividades`,
          { signal }
        );

        return atividades
          .filter(
            (item): item is AtividadeAlunoApiItem & { status: 'publicada' | 'encerrada' } =>
              item.status === 'publicada' || item.status === 'encerrada'
          )
          .map<FeedPostagemItem>((atividade) => ({
            id: atividade.id,
            turmaId: turma.turmaId,
            turmaNome: turma.nome,
            turmaSala: turma.sala,
            turmaPeriodo: turma.periodoLetivo,
            titulo: atividade.titulo,
            descricao: atividade.descricao,
            dataLimite: atividade.dataLimite,
            status: atividade.status,
            dataOrdenacao: atividade.publicadaEm ?? atividade.createdAt,
          }));
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          throw error;
        }
        turmasComErro.push(turma.nome);
        return [];
      }
    })
  );

  const postagens = resultadosPorTurma.flat().sort((a, b) => {
    const diff = obterTimestamp(b.dataOrdenacao) - obterTimestamp(a.dataOrdenacao);
    if (diff !== 0) return diff;
    return a.id.localeCompare(b.id);
  });

  return { turmas, postagens, turmasComErro };
}

export function AlunoFeedWorkspace() {
  const [turmas, setTurmas] = useState<TurmaAlunoItem[]>([]);
  const [postagens, setPostagens] = useState<FeedPostagemItem[]>([]);
  const [turmasComErro, setTurmasComErro] = useState<string[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erroGeral, setErroGeral] = useState<string | null>(null);

  const [busca, setBusca] = useState('');
  const [filtroTurmaId, setFiltroTurmaId] = useState('todas');
  const [filtroStatus, setFiltroStatus] = useState<FiltroStatus>('todas');

  useEffect(() => {
    const controller = new AbortController();

    async function iniciar() {
      try {
        const resultado = await carregarFeed(controller.signal);
        setTurmas(resultado.turmas);
        setPostagens(resultado.postagens);
        setTurmasComErro(resultado.turmasComErro);
        setErroGeral(null);
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setErroGeral(
          obterMensagemErro(
            error,
            'Não foi possível carregar o feed de atividades. Tente novamente.'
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
      const resultado = await carregarFeed();
      setTurmas(resultado.turmas);
      setPostagens(resultado.postagens);
      setTurmasComErro(resultado.turmasComErro);
    } catch (error) {
      setErroGeral(
        obterMensagemErro(
          error,
          'Não foi possível atualizar o feed de atividades. Tente novamente.'
        )
      );
    } finally {
      setCarregando(false);
    }
  }

  const postagensFiltradas = useMemo(() => {
    const termo = busca.trim().toLowerCase();

    return postagens.filter((item) => {
      if (filtroTurmaId !== 'todas' && item.turmaId !== filtroTurmaId) return false;
      if (filtroStatus !== 'todas' && item.status !== filtroStatus) return false;

      if (!termo) return true;

      return (
        item.titulo.toLowerCase().includes(termo) ||
        item.descricao.toLowerCase().includes(termo) ||
        item.turmaNome.toLowerCase().includes(termo)
      );
    });
  }, [postagens, busca, filtroTurmaId, filtroStatus]);

  const temFiltroAtivo =
    busca.trim().length > 0 || filtroTurmaId !== 'todas' || filtroStatus !== 'todas';

  return (
    <section aria-label="Feed de atividades" className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-zinc-500">
          {carregando
            ? 'Carregando atividades recentes...'
            : turmas.length === 0
              ? 'Nenhuma matrícula ativa no momento'
              : `${postagensFiltradas.length} ${postagensFiltradas.length === 1 ? 'atividade' : 'atividades'} em ${turmas.length} ${turmas.length === 1 ? 'turma' : 'turmas'}`}
        </p>

        <div className="flex items-center gap-2">
          <Link
            href="/aluno/turmas"
            className="inline-flex h-9 items-center justify-center rounded-lg border border-zinc-300 bg-white px-3 text-sm font-medium text-zinc-800 transition-colors hover:bg-zinc-50"
          >
            Minhas turmas
          </Link>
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
      </div>

      {erroGeral && <Alert variant="error">{erroGeral}</Alert>}

      {turmasComErro.length > 0 && (
        <Alert variant="warning">
          Não foi possível carregar as atividades de:{' '}
          <span className="font-medium">{turmasComErro.join(', ')}</span>.
        </Alert>
      )}

      {turmas.length > 0 && (
        <Card>
          <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[1fr_220px_180px] lg:items-end">
            <Input
              label="Buscar"
              placeholder="Título, descrição ou turma..."
              value={busca}
              onChange={(event) => setBusca(event.target.value)}
            />

            <Select
              label="Turma"
              value={filtroTurmaId}
              onChange={(event) => setFiltroTurmaId(event.target.value)}
            >
              <option value="todas">Todas as turmas</option>
              {turmas.map((turma) => (
                <option key={turma.turmaId} value={turma.turmaId}>
                  {turma.nome}
                </option>
              ))}
            </Select>

            <Select
              label="Status"
              value={filtroStatus}
              onChange={(event) => setFiltroStatus(event.target.value as FiltroStatus)}
            >
              <option value="todas">Todas</option>
              <option value="publicada">Publicadas</option>
              <option value="encerrada">Encerradas</option>
            </Select>
          </div>
        </Card>
      )}

      {carregando && postagens.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-zinc-500">
            Carregando feed de atividades...
          </CardContent>
        </Card>
      ) : turmas.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <p className="text-sm font-medium text-zinc-900">
              Você ainda não está matriculado em nenhuma turma ativa.
            </p>
            <p className="max-w-md text-sm text-zinc-500">
              Caso já devesse visualizar suas atividades, entre em contato com o seu
              professor ou com a coordenação da escola.
            </p>
            <Link
              href="/aluno/turmas"
              className="inline-flex h-9 items-center justify-center rounded-lg border border-zinc-300 bg-white px-3 text-sm font-medium text-zinc-800 transition-colors hover:bg-zinc-50"
            >
              Ir para Minhas turmas
            </Link>
          </CardContent>
        </Card>
      ) : postagens.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <p className="text-sm font-medium text-zinc-900">
              Nenhuma atividade publicada até o momento.
            </p>
            <p className="max-w-md text-sm text-zinc-500">
              Assim que seus professores publicarem novas atividades, elas aparecerão aqui
              ordenadas das mais recentes para as mais antigas.
            </p>
            <Link
              href="/aluno/turmas"
              className="inline-flex h-9 items-center justify-center rounded-lg border border-zinc-300 bg-white px-3 text-sm font-medium text-zinc-800 transition-colors hover:bg-zinc-50"
            >
              Ver minhas turmas
            </Link>
          </CardContent>
        </Card>
      ) : postagensFiltradas.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <p className="text-sm font-medium text-zinc-900">
              Nenhuma atividade corresponde aos filtros selecionados.
            </p>
            {temFiltroAtivo && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setBusca('');
                  setFiltroTurmaId('todas');
                  setFiltroStatus('todas');
                }}
              >
                Limpar filtros
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {postagensFiltradas.map((postagem) => {
            const encerrada = postagem.status === 'encerrada';
            return (
              <Card
                key={postagem.id}
                className="transition-colors hover:border-zinc-300"
              >
                <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <Link
                        href={`/aluno/turmas/${postagem.turmaId}`}
                        className="inline-flex items-center rounded-full border border-zinc-200 bg-zinc-100 px-2.5 py-0.5 font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-200/70 hover:text-zinc-900"
                      >
                        {postagem.turmaNome}
                      </Link>
                      <span className="text-zinc-400">
                        Sala {postagem.turmaSala} · {postagem.turmaPeriodo}
                      </span>
                      <Badge variant={encerrada ? 'neutral' : 'success'}>
                        {encerrada ? 'Encerrada' : 'Publicada'}
                      </Badge>
                    </div>

                    <div className="space-y-1">
                      <h2 className="text-base font-semibold tracking-tight text-zinc-900">
                        <Link
                          href={`/aluno/atividades/${postagem.id}`}
                          className="transition-colors hover:text-zinc-600 focus-visible:outline-none focus-visible:underline"
                        >
                          {postagem.titulo}
                        </Link>
                      </h2>
                      <p className="line-clamp-2 whitespace-pre-line text-sm text-zinc-600">
                        {postagem.descricao}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500">
                      <span>Prazo: {formatarDataHora(postagem.dataLimite)}</span>
                      <span>Postada em {formatarDataHora(postagem.dataOrdenacao)}</span>
                    </div>
                  </div>

                  <Link
                    href={`/aluno/atividades/${postagem.id}`}
                    className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg border border-zinc-900 bg-zinc-900 px-3.5 text-sm font-medium text-white transition-colors hover:bg-zinc-800"
                  >
                    Abrir atividade
                  </Link>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}
