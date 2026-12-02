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

export interface TurmaAlunoDetalhe {
  turmaId: string;
  nome: string;
  sala: string;
  periodoLetivo: string;
}

interface AtividadeTurmaApiItem {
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

type AtividadeVisivel = AtividadeTurmaApiItem & {
  status: 'publicada' | 'encerrada';
};

type FiltroStatus = 'todas' | 'publicada' | 'encerrada';

interface AlunoTurmaDetalheWorkspaceProps {
  turma: TurmaAlunoDetalhe;
}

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

function normalizarAtividades(dados: AtividadeTurmaApiItem[]): AtividadeVisivel[] {
  return dados
    .filter(
      (item): item is AtividadeVisivel =>
        item.status === 'publicada' || item.status === 'encerrada'
    )
    .sort((a, b) => {
      const diff =
        obterTimestamp(b.publicadaEm ?? b.createdAt) -
        obterTimestamp(a.publicadaEm ?? a.createdAt);
      if (diff !== 0) return diff;
      return a.id.localeCompare(b.id);
    });
}

export function AlunoTurmaDetalheWorkspace({ turma }: AlunoTurmaDetalheWorkspaceProps) {
  const [atividades, setAtividades] = useState<AtividadeVisivel[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const [busca, setBusca] = useState('');
  const [filtroStatus, setFiltroStatus] = useState<FiltroStatus>('todas');

  useEffect(() => {
    const controller = new AbortController();

    async function carregar() {
      try {
        const dados = await apiRequest<AtividadeTurmaApiItem[]>(
          `/api/v1/turmas/${turma.turmaId}/atividades`,
          { signal: controller.signal }
        );
        setAtividades(normalizarAtividades(dados));
        setErro(null);
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setErro(
          obterMensagemErro(
            error,
            'Não foi possível carregar as atividades desta turma. Tente novamente.'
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
  }, [turma.turmaId]);

  async function recarregar() {
    setCarregando(true);
    setErro(null);

    try {
      const dados = await apiRequest<AtividadeTurmaApiItem[]>(
        `/api/v1/turmas/${turma.turmaId}/atividades`
      );
      setAtividades(normalizarAtividades(dados));
    } catch (error) {
      setErro(
        obterMensagemErro(
          error,
          'Não foi possível atualizar as atividades da turma. Tente novamente.'
        )
      );
    } finally {
      setCarregando(false);
    }
  }

  const atividadesFiltradas = useMemo(() => {
    const termo = busca.trim().toLowerCase();

    return atividades.filter((item) => {
      if (filtroStatus !== 'todas' && item.status !== filtroStatus) return false;
      if (!termo) return true;

      return (
        item.titulo.toLowerCase().includes(termo) ||
        item.descricao.toLowerCase().includes(termo)
      );
    });
  }, [atividades, busca, filtroStatus]);

  const temFiltroAtivo = busca.trim().length > 0 || filtroStatus !== 'todas';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Caminho de navegação" className="flex items-center gap-2 text-sm">
          <Link
            href="/aluno/turmas"
            className="text-zinc-500 transition-colors hover:text-zinc-900"
          >
            Minhas turmas
          </Link>
          <span aria-hidden="true" className="text-zinc-400">
            /
          </span>
          <span className="font-medium text-zinc-900">{turma.nome}</span>
        </nav>

        <div className="flex items-center gap-2">
          <Badge variant="neutral">Sala {turma.sala}</Badge>
          <Badge variant="neutral">{turma.periodoLetivo}</Badge>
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

      {erro && <Alert variant="error">{erro}</Alert>}

      <Card>
        <div className="grid gap-3 border-b border-zinc-100 p-4 sm:grid-cols-[1fr_190px] sm:items-end">
          <Input
            label="Buscar atividade"
            placeholder="Título ou descrição..."
            value={busca}
            onChange={(event) => setBusca(event.target.value)}
            disabled={carregando && atividades.length === 0}
          />
          <Select
            label="Status"
            value={filtroStatus}
            onChange={(event) => setFiltroStatus(event.target.value as FiltroStatus)}
            disabled={carregando && atividades.length === 0}
          >
            <option value="todas">Todas</option>
            <option value="publicada">Publicadas</option>
            <option value="encerrada">Encerradas</option>
          </Select>
        </div>

        {carregando && atividades.length === 0 ? (
          <CardContent className="py-12 text-center text-sm text-zinc-500">
            Carregando atividades da turma...
          </CardContent>
        ) : atividades.length === 0 ? (
          <CardContent className="space-y-2 py-12 text-center">
            <p className="text-sm font-medium text-zinc-900">
              Nenhuma atividade publicada nesta turma ainda.
            </p>
            <p className="text-sm text-zinc-500">
              Quando o professor publicar uma atividade, ela aparecerá aqui.
            </p>
          </CardContent>
        ) : atividadesFiltradas.length === 0 ? (
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <p className="text-sm font-medium text-zinc-900">
              Nenhuma atividade encontrada com os filtros aplicados.
            </p>
            {temFiltroAtivo && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setBusca('');
                  setFiltroStatus('todas');
                }}
              >
                Limpar filtros
              </Button>
            )}
          </CardContent>
        ) : (
          <ul className="divide-y divide-zinc-100">
            {atividadesFiltradas.map((atividade) => {
              const encerrada = atividade.status === 'encerrada';
              return (
                <li
                  key={atividade.id}
                  className="flex flex-col gap-3 px-6 py-4 transition-colors hover:bg-zinc-50/70 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-semibold text-zinc-900">
                        <Link
                          href={`/aluno/atividades/${atividade.id}`}
                          className="transition-colors hover:text-zinc-600 focus-visible:outline-none focus-visible:underline"
                        >
                          {atividade.titulo}
                        </Link>
                      </h2>
                      <Badge variant={encerrada ? 'neutral' : 'success'}>
                        {encerrada ? 'Encerrada' : 'Publicada'}
                      </Badge>
                    </div>

                    <p className="line-clamp-2 whitespace-pre-line text-sm text-zinc-600">
                      {atividade.descricao}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500">
                      <span>Prazo: {formatarDataHora(atividade.dataLimite)}</span>
                      <span>
                        Postada em {formatarDataHora(atividade.publicadaEm ?? atividade.createdAt)}
                      </span>
                    </div>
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
    </div>
  );
}
