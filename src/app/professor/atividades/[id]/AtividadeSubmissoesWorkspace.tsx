'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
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
  Modal,
  Select,
  Textarea,
} from '@/src/components/ui';
import { ApiClientError, apiRequest } from '@/src/lib/api-client';
import { revisarSubmissaoSchema } from '@/src/modules/submissoes/schema';

export type AtividadeStatus = 'rascunho' | 'publicada' | 'encerrada';
export type SubmissaoStatus = 'enviada' | 'recebida' | 'ajustes_solicitados' | 'aprovada';
export type RevisaoStatus = 'recebida' | 'ajustes_solicitados' | 'aprovada';

export interface AtividadeDetalheResumo {
  id: string;
  turmaId: string;
  turmaNome: string;
  titulo: string;
  descricao: string;
  dataLimite: string | null;
  permiteAtraso: boolean;
  status: AtividadeStatus;
}

export interface AnexoSubmissaoItem {
  id: string;
  nomeOriginal: string;
  mimeType: string;
  tamanhoBytes: number;
}

export interface SubmissaoItem {
  id: string;
  atividadeId: string;
  alunoId: string;
  alunoNome: string;
  alunoLogin?: string | null;
  textoResposta: string;
  status: SubmissaoStatus;
  feedbackProfessor: string | null;
  recebidoPorId: string | null;
  recebidoEm: string | null;
  enviadoEm: string;
  updatedAt: string;
  anexos?: AnexoSubmissaoItem[];
}

interface AlunoIdentificadorItem {
  alunoId: string;
  login: string | null;
  email: string | null;
}

interface DownloadAnexoResponse {
  anexoId: string;
  nomeOriginal: string;
  mimeType: string;
  tamanhoBytes: number;
  downloadUrl: string;
}

interface RevisaoResposta {
  id: string;
  status: SubmissaoStatus;
  feedbackProfessor: string | null;
  recebidoPorId: string | null;
  recebidoEm: string | null;
  updatedAt: string;
}

interface AtividadeSubmissoesWorkspaceProps {
  atividade: AtividadeDetalheResumo;
}

type FiltroStatusSubmissao = 'todas' | SubmissaoStatus;

const FORM_REVISAO_ID = 'form-revisao-submissao';

const ATIVIDADE_STATUS_BADGE: Record<
  AtividadeStatus,
  { label: string; variant: 'neutral' | 'success' | 'warning' }
> = {
  rascunho: { label: 'Rascunho', variant: 'neutral' },
  publicada: { label: 'Publicada', variant: 'success' },
  encerrada: { label: 'Encerrada', variant: 'warning' },
};

const SUBMISSAO_STATUS_BADGE: Record<
  SubmissaoStatus,
  { label: string; variant: 'neutral' | 'success' | 'warning' }
> = {
  enviada: { label: 'Enviada', variant: 'neutral' },
  recebida: { label: 'Recebida', variant: 'neutral' },
  ajustes_solicitados: { label: 'Ajustes solicitados', variant: 'warning' },
  aprovada: { label: 'Aprovada', variant: 'success' },
};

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

function formatarTamanhoArquivo(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function obterMensagemErro(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) {
    return error.message;
  }
  return fallback;
}

export function AtividadeSubmissoesWorkspace({
  atividade,
}: AtividadeSubmissoesWorkspaceProps) {
  const [submissoes, setSubmissoes] = useState<SubmissaoItem[]>([]);
  const [identificadoresPorAluno, setIdentificadoresPorAluno] = useState<
    Record<string, string>
  >({});
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [feedbackSucesso, setFeedbackSucesso] = useState<string | null>(null);

  const [busca, setBusca] = useState('');
  const [filtroStatus, setFiltroStatus] = useState<FiltroStatusSubmissao>('todas');

  // Download de anexos
  const [baixandoAnexoId, setBaixandoAnexoId] = useState<string | null>(null);
  const [erroDownload, setErroDownload] = useState<string | null>(null);

  // Modal de revisão
  const [submissaoEmRevisao, setSubmissaoEmRevisao] = useState<SubmissaoItem | null>(null);
  const [statusRevisao, setStatusRevisao] = useState<RevisaoStatus>('recebida');
  const [feedbackProfessor, setFeedbackProfessor] = useState('');
  const [erroFeedback, setErroFeedback] = useState<string | undefined>(undefined);
  const [erroRevisao, setErroRevisao] = useState<string | null>(null);
  const [salvandoRevisao, setSalvandoRevisao] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    async function carregar() {
      try {
        const [listaSubmissoes, listaAlunos] = await Promise.all([
          apiRequest<SubmissaoItem[]>(
            `/api/v1/atividades/${atividade.id}/submissoes`,
            { signal: controller.signal }
          ),
          apiRequest<AlunoIdentificadorItem[]>(
            `/api/v1/turmas/${atividade.turmaId}/alunos`,
            { signal: controller.signal }
          ).catch(() => []),
        ]);

        const mapa: Record<string, string> = {};
        for (const aluno of listaAlunos) {
          const idVisivel = aluno.login ?? aluno.email;
          if (idVisivel) {
            mapa[aluno.alunoId] = idVisivel;
          }
        }

        setSubmissoes(listaSubmissoes);
        setIdentificadoresPorAluno(mapa);
        setErro(null);
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setErro(
          obterMensagemErro(
            error,
            'Não foi possível carregar as submissões desta atividade. Tente novamente.'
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
  }, [atividade.id, atividade.turmaId]);

  async function recarregarSubmissoes() {
    setCarregando(true);
    setErro(null);

    try {
      const lista = await apiRequest<SubmissaoItem[]>(
        `/api/v1/atividades/${atividade.id}/submissoes`
      );
      setSubmissoes(lista);
    } catch (error) {
      setErro(
        obterMensagemErro(
          error,
          'Não foi possível atualizar as submissões. Tente novamente.'
        )
      );
    } finally {
      setCarregando(false);
    }
  }

  const contadores = useMemo(() => {
    const resultado: Record<SubmissaoStatus, number> = {
      enviada: 0,
      recebida: 0,
      ajustes_solicitados: 0,
      aprovada: 0,
    };
    for (const item of submissoes) {
      resultado[item.status] += 1;
    }
    return resultado;
  }, [submissoes]);

  const submissoesFiltradas = useMemo(() => {
    const termo = busca.trim().toLowerCase();

    return submissoes.filter((item) => {
      if (filtroStatus !== 'todas' && item.status !== filtroStatus) return false;
      if (!termo) return true;

      const loginAluno = item.alunoLogin ?? identificadoresPorAluno[item.alunoId] ?? '';
      return (
        item.alunoNome.toLowerCase().includes(termo) ||
        loginAluno.toLowerCase().includes(termo) ||
        item.textoResposta.toLowerCase().includes(termo)
      );
    });
  }, [submissoes, filtroStatus, busca, identificadoresPorAluno]);

  function abrirModalRevisao(submissao: SubmissaoItem) {
    const statusInicial: RevisaoStatus =
      submissao.status === 'enviada' ? 'recebida' : submissao.status;
    setSubmissaoEmRevisao(submissao);
    setStatusRevisao(statusInicial);
    setFeedbackProfessor(submissao.feedbackProfessor ?? '');
    setErroFeedback(undefined);
    setErroRevisao(null);
  }

  async function handleSalvarRevisao(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!submissaoEmRevisao) return;

    setErroRevisao(null);
    const feedbackLimpo = feedbackProfessor.trim() ? feedbackProfessor.trim() : null;

    const parsed = revisarSubmissaoSchema.safeParse({
      submissaoId: submissaoEmRevisao.id,
      status: statusRevisao,
      feedbackProfessor: feedbackLimpo,
    });

    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      if (issue?.path[0] === 'feedbackProfessor') {
        setErroFeedback(issue.message);
      } else {
        setErroRevisao(issue?.message ?? 'Dados de revisão inválidos.');
      }
      return;
    }

    setErroFeedback(undefined);
    setSalvandoRevisao(true);

    try {
      const atualizada = await apiRequest<RevisaoResposta>(
        `/api/v1/submissoes/${submissaoEmRevisao.id}/revisao`,
        {
          method: 'PATCH',
          body: {
            status: parsed.data.status,
            feedbackProfessor: parsed.data.feedbackProfessor,
          },
        }
      );

      const nomeAluno = submissaoEmRevisao.alunoNome;
      setSubmissoes((anteriores) =>
        anteriores.map((item) =>
          item.id === atualizada.id
            ? {
                ...item,
                status: atualizada.status,
                feedbackProfessor: atualizada.feedbackProfessor,
                recebidoPorId: atualizada.recebidoPorId,
                recebidoEm: atualizada.recebidoEm,
                updatedAt: atualizada.updatedAt,
              }
            : item
        )
      );

      setSubmissaoEmRevisao(null);
      setFeedbackSucesso(
        `Revisão de ${nomeAluno} registrada como "${SUBMISSAO_STATUS_BADGE[atualizada.status].label}".`
      );
    } catch (error) {
      setErroRevisao(
        obterMensagemErro(
          error,
          'Não foi possível salvar a revisão da entrega. Tente novamente.'
        )
      );
    } finally {
      setSalvandoRevisao(false);
    }
  }

  async function handleBaixarAnexo(anexoId: string) {
    setBaixandoAnexoId(anexoId);
    setErroDownload(null);

    try {
      const resultado = await apiRequest<DownloadAnexoResponse>(
        `/api/v1/anexos/${anexoId}/download`
      );
      window.open(resultado.downloadUrl, '_blank', 'noopener,noreferrer');
    } catch (error) {
      setErroDownload(
        obterMensagemErro(
          error,
          'Não foi possível gerar o link temporário do anexo. Tente novamente.'
        )
      );
    } finally {
      setBaixandoAnexoId(null);
    }
  }

  const atividadeBadge = ATIVIDADE_STATUS_BADGE[atividade.status];

  return (
    <div className="space-y-6">
      <nav
        aria-label="Caminho de navegação"
        className="flex flex-wrap items-center gap-2 text-sm"
      >
        <Link
          href="/professor"
          className="text-zinc-500 transition-colors hover:text-zinc-900"
        >
          Minhas turmas
        </Link>
        <span aria-hidden="true" className="text-zinc-400">
          /
        </span>
        <Link
          href={`/professor/turmas/${atividade.turmaId}`}
          className="text-zinc-500 transition-colors hover:text-zinc-900"
        >
          {atividade.turmaNome}
        </Link>
        <span aria-hidden="true" className="text-zinc-400">
          /
        </span>
        <span className="font-medium text-zinc-900">{atividade.titulo}</span>
      </nav>

      {/* Cabeçalho da atividade e contadores */}
      <Card>
        <CardHeader className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle as="h2" className="text-base">
                  {atividade.titulo}
                </CardTitle>
                <Badge variant={atividadeBadge.variant}>{atividadeBadge.label}</Badge>
              </div>
              <CardDescription>
                Prazo: {formatarDataHora(atividade.dataLimite)} ·{' '}
                {atividade.permiteAtraso
                  ? 'Aceita entregas em atraso'
                  : 'Bloqueia após o prazo'}
              </CardDescription>
            </div>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={recarregarSubmissoes}
              loading={carregando}
            >
              Atualizar entregas
            </Button>
          </div>

          <p className="whitespace-pre-line text-sm text-zinc-600">{atividade.descricao}</p>
        </CardHeader>

        <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2.5">
            <p className="text-xs text-zinc-500">Total</p>
            <p className="mt-0.5 text-lg font-semibold text-zinc-900">{submissoes.length}</p>
          </div>
          <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2.5">
            <p className="text-xs text-zinc-500">Enviadas</p>
            <p className="mt-0.5 text-lg font-semibold text-zinc-900">
              {contadores.enviada}
            </p>
          </div>
          <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2.5">
            <p className="text-xs text-zinc-500">Recebidas</p>
            <p className="mt-0.5 text-lg font-semibold text-zinc-900">
              {contadores.recebida}
            </p>
          </div>
          <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2.5">
            <p className="text-xs text-zinc-500">Ajustes</p>
            <p className="mt-0.5 text-lg font-semibold text-amber-800">
              {contadores.ajustes_solicitados}
            </p>
          </div>
          <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2.5">
            <p className="text-xs text-zinc-500">Aprovadas</p>
            <p className="mt-0.5 text-lg font-semibold text-emerald-700">
              {contadores.aprovada}
            </p>
          </div>
        </CardContent>
      </Card>

      {feedbackSucesso && <Alert variant="success">{feedbackSucesso}</Alert>}
      {erro && <Alert variant="error">{erro}</Alert>}
      {erroDownload && <Alert variant="error">{erroDownload}</Alert>}

      {/* Filtros */}
      <div className="grid gap-3 sm:grid-cols-[1fr_220px] sm:items-end">
        <Input
          label="Buscar entrega"
          placeholder="Nome do aluno, login ou trecho da resposta..."
          value={busca}
          onChange={(event) => setBusca(event.target.value)}
          disabled={carregando && submissoes.length === 0}
        />

        <Select
          label="Status da entrega"
          value={filtroStatus}
          onChange={(event) =>
            setFiltroStatus(event.target.value as FiltroStatusSubmissao)
          }
          disabled={carregando && submissoes.length === 0}
        >
          <option value="todas">Todas</option>
          <option value="enviada">Enviadas</option>
          <option value="recebida">Recebidas</option>
          <option value="ajustes_solicitados">Ajustes solicitados</option>
          <option value="aprovada">Aprovadas</option>
        </Select>
      </div>

      {/* Lista de submissões */}
      {carregando && submissoes.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-zinc-500">
            Carregando entregas dos alunos...
          </CardContent>
        </Card>
      ) : submissoes.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-sm font-medium text-zinc-900">
              Nenhuma entrega enviada até o momento.
            </p>
            <p className="mt-1 text-sm text-zinc-500">
              Assim que os alunos responderem a esta atividade, as entregas aparecerão aqui
              para revisão.
            </p>
          </CardContent>
        </Card>
      ) : submissoesFiltradas.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <p className="text-sm font-medium text-zinc-900">
              Nenhuma entrega encontrada para os filtros selecionados.
            </p>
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
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {submissoesFiltradas.map((submissao) => {
            const statusBadge = SUBMISSAO_STATUS_BADGE[submissao.status];
            const identificadorAluno =
              submissao.alunoLogin ?? identificadoresPorAluno[submissao.alunoId];

            return (
              <Card key={submissao.id}>
                <CardContent className="space-y-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-zinc-900">
                          {submissao.alunoNome}
                        </h3>
                        {identificadorAluno && (
                          <span className="font-mono text-xs text-zinc-500">
                            {identificadorAluno}
                          </span>
                        )}
                        <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500">
                        <span>
                          Última atualização: {formatarDataHora(submissao.updatedAt)}
                        </span>
                        {submissao.recebidoEm && (
                          <span>Recebida em: {formatarDataHora(submissao.recebidoEm)}</span>
                        )}
                      </div>
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      onClick={() => abrirModalRevisao(submissao)}
                    >
                      Revisar
                    </Button>
                  </div>

                  <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-3">
                    <p className="mb-1 text-xs font-medium text-zinc-500">
                      Resposta do aluno
                    </p>
                    <p className="whitespace-pre-line text-sm text-zinc-800">
                      {submissao.textoResposta}
                    </p>
                  </div>

                  {submissao.feedbackProfessor && (
                    <div className="rounded-lg border border-zinc-200 bg-white px-4 py-3">
                      <p className="mb-1 text-xs font-medium text-zinc-500">
                        Parecer do professor
                      </p>
                      <p className="whitespace-pre-line text-sm text-zinc-700">
                        {submissao.feedbackProfessor}
                      </p>
                    </div>
                  )}

                  <div className="space-y-2">
                    <p className="text-xs font-medium text-zinc-500">Anexos</p>
                    {submissao.anexos === undefined ? (
                      <p className="text-xs text-zinc-400">
                        Anexos não retornados na listagem atual da API.
                      </p>
                    ) : submissao.anexos.length === 0 ? (
                      <p className="text-xs text-zinc-500">Nenhum anexo enviado.</p>
                    ) : (
                      <ul className="divide-y divide-zinc-100 rounded-lg border border-zinc-200">
                        {submissao.anexos.map((anexo) => (
                          <li
                            key={anexo.id}
                            className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-sm"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-medium text-zinc-800">
                                {anexo.nomeOriginal}
                              </p>
                              <p className="text-xs text-zinc-500">
                                {formatarTamanhoArquivo(anexo.tamanhoBytes)}
                              </p>
                            </div>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              loading={baixandoAnexoId === anexo.id}
                              onClick={() => handleBaixarAnexo(anexo.id)}
                            >
                              {baixandoAnexoId === anexo.id ? 'Gerando link...' : 'Baixar'}
                            </Button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Modal: Revisão da submissão */}
      <Modal
        open={submissaoEmRevisao !== null}
        onClose={() => {
          if (!salvandoRevisao) setSubmissaoEmRevisao(null);
        }}
        closeable={!salvandoRevisao}
        title="Revisar entrega"
        description={
          submissaoEmRevisao
            ? `Entrega de ${submissaoEmRevisao.alunoNome}`
            : undefined
        }
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setSubmissaoEmRevisao(null)}
              disabled={salvandoRevisao}
            >
              Cancelar
            </Button>
            <Button type="submit" form={FORM_REVISAO_ID} loading={salvandoRevisao}>
              {salvandoRevisao ? 'Salvando revisão...' : 'Salvar revisão'}
            </Button>
          </>
        }
      >
        <form
          id={FORM_REVISAO_ID}
          onSubmit={handleSalvarRevisao}
          noValidate
          className="space-y-4"
        >
          {erroRevisao && <Alert variant="error">{erroRevisao}</Alert>}

          <Select
            label="Resultado da revisão"
            value={statusRevisao}
            onChange={(event) => setStatusRevisao(event.target.value as RevisaoStatus)}
            disabled={salvandoRevisao}
          >
            <option value="recebida">
              Recebida — confirma recebimento e bloqueia novas edições do aluno
            </option>
            <option value="ajustes_solicitados">
              Ajustes solicitados — libera o aluno para editar e reenviar
            </option>
            <option value="aprovada">
              Aprovada — aprova a entrega e mantém bloqueada para edição
            </option>
          </Select>

          <Textarea
            label="Parecer do professor (opcional)"
            name="feedbackProfessor"
            rows={4}
            placeholder="Escreva orientações, pontos positivos ou ajustes necessários..."
            hint="Máximo de 5.000 caracteres."
            value={feedbackProfessor}
            onChange={(event) => {
              setFeedbackProfessor(event.target.value);
              if (erroFeedback) setErroFeedback(undefined);
            }}
            error={erroFeedback}
            disabled={salvandoRevisao}
          />
        </form>
      </Modal>
    </div>
  );
}
