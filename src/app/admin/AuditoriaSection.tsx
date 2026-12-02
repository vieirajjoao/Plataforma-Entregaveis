'use client';

import { useEffect, useMemo, useState } from 'react';
import type { SessionActor } from '@/src/core/auth';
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

export interface AuditLogItem {
  id: string;
  acao: string;
  entidade: string;
  entidadeId: string;
  metadados: Record<string, unknown> | null;
  createdAt: string;
  atorId: string;
  atorNome: string;
  atorRole: SessionActor['role'];
}

type LimiteConsulta = '50' | '100' | '200';

const ITENS_POR_PAGINA = 15;

const ROLE_LABELS: Record<SessionActor['role'], string> = {
  admin: 'Administrador',
  professor: 'Professor',
  aluno: 'Aluno',
};

const ACAO_LABELS: Record<string, string> = {
  'usuario.criar_professor': 'Cadastro de professor',
  'usuario.criar_aluno': 'Cadastro de aluno',
  'usuario.reset_senha': 'Redefinição de senha temporária',
  'usuario.trocar_propria_senha': 'Troca da própria senha',
  'usuario.desativar': 'Desativação de conta',
  'usuario.reativar': 'Reativação de conta',
  'usuario.solicitar_recuperacao_senha': 'Solicitação de recuperação de senha',
  'turma.criar': 'Criação de turma',
  'turma.vincular_docente': 'Vínculo de docente na turma',
  'matricula.matricular': 'Matrícula de aluno',
  'matricula.alterar_status': 'Alteração de status de matrícula',
  'atividade.criar': 'Criação de atividade',
  'atividade.atualizar': 'Atualização de atividade',
  'atividade.arquivar': 'Arquivamento de atividade',
  'submissao.enviada': 'Entrega enviada',
  'submissao.recebida': 'Entrega marcada como recebida',
  'submissao.ajustes_solicitados': 'Ajustes solicitados na entrega',
  'submissao.aprovada': 'Entrega aprovada',
};

const ENTIDADE_LABELS: Record<string, string> = {
  usuarios: 'Usuários',
  turmas: 'Turmas',
  turma_docentes: 'Docentes da turma',
  matriculas: 'Matrículas',
  atividades: 'Atividades',
  submissoes: 'Submissões',
  anexos: 'Anexos',
};

const formatadorDataHora = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

function formatarDataHora(valor: string): string {
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return '—';
  return formatadorDataHora.format(data);
}

function formatarLabelAcao(acao: string): string {
  return ACAO_LABELS[acao] ?? acao;
}

function formatarLabelEntidade(entidade: string): string {
  return ENTIDADE_LABELS[entidade] ?? entidade;
}

function abreviarId(id: string): string {
  return id.length > 8 ? `${id.slice(0, 8)}...` : id;
}

function possuiMetadados(metadados: Record<string, unknown> | null): metadados is Record<string, unknown> {
  return Boolean(metadados && Object.keys(metadados).length > 0);
}

function obterMensagemErro(error: unknown): string {
  if (error instanceof ApiClientError) {
    return error.message;
  }
  return 'Não foi possível carregar os registros de auditoria. Tente novamente.';
}

export function AuditoriaSection() {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const [limite, setLimite] = useState<LimiteConsulta>('50');
  const [busca, setBusca] = useState('');
  const [filtroEntidade, setFiltroEntidade] = useState('todas');
  const [filtroAcao, setFiltroAcao] = useState('todas');
  const [paginaAtual, setPaginaAtual] = useState(1);

  useEffect(() => {
    const controller = new AbortController();

    async function carregarLogs() {
      try {
        const dados = await apiRequest<AuditLogItem[]>(
          `/api/v1/auditoria?limite=${limite}`,
          {
            signal: controller.signal,
          }
        );
        setLogs(dados);
        setErro(null);
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setErro(obterMensagemErro(error));
      } finally {
        if (!controller.signal.aborted) {
          setCarregando(false);
        }
      }
    }

    void carregarLogs();

    return () => {
      controller.abort();
    };
  }, [limite]);

  async function handleAtualizar() {
    setCarregando(true);
    setErro(null);

    try {
      const dados = await apiRequest<AuditLogItem[]>(`/api/v1/auditoria?limite=${limite}`);
      setLogs(dados);
      setPaginaAtual(1);
    } catch (error) {
      setErro(obterMensagemErro(error));
    } finally {
      setCarregando(false);
    }
  }

  const entidadesDisponiveis = useMemo(() => {
    const conjunto = new Set(logs.map((item) => item.entidade));
    return Array.from(conjunto).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [logs]);

  const acoesDisponiveis = useMemo(() => {
    const conjunto = new Set(logs.map((item) => item.acao));
    return Array.from(conjunto).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [logs]);

  const logsFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();

    return logs.filter((log) => {
      if (filtroEntidade !== 'todas' && log.entidade !== filtroEntidade) return false;
      if (filtroAcao !== 'todas' && log.acao !== filtroAcao) return false;

      if (!termo) return true;

      const labelAcao = formatarLabelAcao(log.acao).toLowerCase();
      return (
        log.atorNome.toLowerCase().includes(termo) ||
        log.acao.toLowerCase().includes(termo) ||
        labelAcao.includes(termo) ||
        log.entidade.toLowerCase().includes(termo) ||
        log.entidadeId.toLowerCase().includes(termo)
      );
    });
  }, [logs, busca, filtroEntidade, filtroAcao]);

  const totalPaginas = Math.max(1, Math.ceil(logsFiltrados.length / ITENS_POR_PAGINA));
  const paginaSegura = Math.min(paginaAtual, totalPaginas);

  const logsPaginados = useMemo(() => {
    const inicio = (paginaSegura - 1) * ITENS_POR_PAGINA;
    return logsFiltrados.slice(inicio, inicio + ITENS_POR_PAGINA);
  }, [logsFiltrados, paginaSegura]);

  const temFiltroAtivo =
    busca.trim().length > 0 || filtroEntidade !== 'todas' || filtroAcao !== 'todas';

  return (
    <section aria-label="Trilha de auditoria" className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-zinc-900">
            Trilha de auditoria
          </h2>
          <p className="text-sm text-zinc-500">
            {carregando
              ? 'Carregando registros recentes...'
              : `${logsFiltrados.length} ${logsFiltrados.length === 1 ? 'registro exibido' : 'registros exibidos'} (de ${logs.length} carregados)`}
          </p>
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={handleAtualizar}
          loading={carregando}
        >
          Atualizar
        </Button>
      </div>

      {erro && <Alert variant="error">{erro}</Alert>}

      <Card>
        <div className="grid gap-3 border-b border-zinc-100 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <Input
            label="Buscar"
            placeholder="Ator, ação ou ID..."
            value={busca}
            onChange={(event) => {
              setBusca(event.target.value);
              setPaginaAtual(1);
            }}
          />

          <Select
            label="Entidade"
            value={filtroEntidade}
            onChange={(event) => {
              setFiltroEntidade(event.target.value);
              setPaginaAtual(1);
            }}
          >
            <option value="todas">Todas</option>
            {entidadesDisponiveis.map((entidade) => (
              <option key={entidade} value={entidade}>
                {formatarLabelEntidade(entidade)}
              </option>
            ))}
          </Select>

          <Select
            label="Ação"
            value={filtroAcao}
            onChange={(event) => {
              setFiltroAcao(event.target.value);
              setPaginaAtual(1);
            }}
          >
            <option value="todas">Todas</option>
            {acoesDisponiveis.map((acao) => (
              <option key={acao} value={acao}>
                {formatarLabelAcao(acao)}
              </option>
            ))}
          </Select>

          <Select
            label="Registros recentes"
            value={limite}
            onChange={(event) => {
              setLimite(event.target.value as LimiteConsulta);
              setFiltroEntidade('todas');
              setFiltroAcao('todas');
              setPaginaAtual(1);
              setCarregando(true);
              setErro(null);
            }}
          >
            <option value="50">Últimos 50</option>
            <option value="100">Últimos 100</option>
            <option value="200">Últimos 200</option>
          </Select>
        </div>

        {carregando && logs.length === 0 ? (
          <CardContent className="py-12 text-center text-sm text-zinc-500">
            Carregando trilha de auditoria...
          </CardContent>
        ) : logs.length === 0 ? (
          <CardContent className="py-12 text-center">
            <p className="text-sm font-medium text-zinc-900">
              Nenhum evento registrado até o momento.
            </p>
            <p className="mt-1 text-sm text-zinc-500">
              As ações administrativas e acadêmicas aparecerão aqui automaticamente.
            </p>
          </CardContent>
        ) : logsFiltrados.length === 0 ? (
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <p className="text-sm font-medium text-zinc-900">
              Nenhum registro corresponde aos filtros selecionados.
            </p>
            {temFiltroAtivo && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setBusca('');
                  setFiltroEntidade('todas');
                  setFiltroAcao('todas');
                  setPaginaAtual(1);
                }}
              >
                Limpar filtros
              </Button>
            )}
          </CardContent>
        ) : (
          <>
            {/* Tabela para telas médias e maiores */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-zinc-100 text-xs font-medium text-zinc-500">
                    <th className="px-6 py-3 font-medium">Data e hora</th>
                    <th className="px-4 py-3 font-medium">Ação</th>
                    <th className="px-4 py-3 font-medium">Entidade</th>
                    <th className="px-4 py-3 font-medium">Ator</th>
                    <th className="px-6 py-3 font-medium">Metadados</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 align-top">
                  {logsPaginados.map((log) => (
                    <tr key={log.id} className="hover:bg-zinc-50/70">
                      <td className="whitespace-nowrap px-6 py-3.5 text-zinc-600">
                        {formatarDataHora(log.createdAt)}
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-zinc-900">
                          {formatarLabelAcao(log.acao)}
                        </p>
                        <p className="font-mono text-xs text-zinc-500">{log.acao}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="text-zinc-800">{formatarLabelEntidade(log.entidade)}</p>
                        <p
                          className="font-mono text-xs text-zinc-500"
                          title={log.entidadeId}
                        >
                          {abreviarId(log.entidadeId)}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-zinc-800">{log.atorNome}</span>
                          <Badge variant="neutral">{ROLE_LABELS[log.atorRole]}</Badge>
                        </div>
                      </td>
                      <td className="px-6 py-3.5">
                        {possuiMetadados(log.metadados) ? (
                          <details className="group">
                            <summary className="cursor-pointer text-xs font-medium text-zinc-600 underline-offset-4 hover:text-zinc-900 hover:underline">
                              Ver detalhes
                            </summary>
                            <pre className="mt-2 max-w-xs overflow-x-auto rounded-lg border border-zinc-200 bg-zinc-50 p-2.5 font-mono text-xs text-zinc-700">
                              {JSON.stringify(log.metadados, null, 2)}
                            </pre>
                          </details>
                        ) : (
                          <span className="text-zinc-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Lista empilhada para telas menores */}
            <ul className="divide-y divide-zinc-100 md:hidden">
              {logsPaginados.map((log) => (
                <li key={log.id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium text-zinc-900">
                        {formatarLabelAcao(log.acao)}
                      </p>
                      <p className="font-mono text-xs text-zinc-500">{log.acao}</p>
                    </div>
                    <span className="shrink-0 text-xs text-zinc-500">
                      {formatarDataHora(log.createdAt)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-600">
                    <span>
                      Ator: <span className="font-medium text-zinc-800">{log.atorNome}</span>
                    </span>
                    <Badge variant="neutral">{ROLE_LABELS[log.atorRole]}</Badge>
                  </div>

                  <p className="text-xs text-zinc-500">
                    {formatarLabelEntidade(log.entidade)} ·{' '}
                    <span className="font-mono" title={log.entidadeId}>
                      {abreviarId(log.entidadeId)}
                    </span>
                  </p>

                  {possuiMetadados(log.metadados) && (
                    <details className="pt-1">
                      <summary className="cursor-pointer text-xs font-medium text-zinc-600 hover:text-zinc-900">
                        Ver detalhes
                      </summary>
                      <pre className="mt-2 overflow-x-auto rounded-lg border border-zinc-200 bg-zinc-50 p-2.5 font-mono text-xs text-zinc-700">
                        {JSON.stringify(log.metadados, null, 2)}
                      </pre>
                    </details>
                  )}
                </li>
              ))}
            </ul>

            <div className="flex flex-col gap-3 border-t border-zinc-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <p className="text-xs text-zinc-500">
                Página {paginaSegura} de {totalPaginas} · {logsFiltrados.length}{' '}
                {logsFiltrados.length === 1 ? 'registro' : 'registros'}
              </p>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={paginaSegura <= 1}
                  onClick={() => setPaginaAtual((prev) => Math.max(1, prev - 1))}
                >
                  Anterior
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={paginaSegura >= totalPaginas}
                  onClick={() => setPaginaAtual((prev) => Math.min(totalPaginas, prev + 1))}
                >
                  Próxima
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>
    </section>
  );
}
