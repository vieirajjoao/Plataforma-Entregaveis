'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { SenhaTemporariaModal } from '@/src/components/shared/SenhaTemporariaModal';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  Input,
  Modal,
  Select,
} from '@/src/components/ui';
import { ApiClientError, apiRequest } from '@/src/lib/api-client';
import { criarProfessorSchema } from '@/src/modules/usuarios/schema';

export interface ProfessorItem {
  id: string;
  nome: string;
  email: string | null;
  role: 'admin' | 'professor' | 'aluno';
  ativo: boolean;
  precisaTrocarSenha?: boolean;
  createdAt: string;
}

interface CriarProfessorResponse {
  usuario: ProfessorItem;
  senhaTemporaria: string;
}

interface ResetarSenhaResponse {
  usuarioId: string;
  senhaTemporaria: string;
}

interface SenhaTemporariaDialogState {
  titulo: string;
  nomeUsuario: string;
  email: string;
  senhaTemporaria: string;
}

type FiltroStatus = 'todos' | 'ativos' | 'inativos';

interface ErrosNovoProfessor {
  nome?: string;
  email?: string;
}

const FORM_NOVO_PROFESSOR_ID = 'form-novo-professor';

const formatadorData = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

function formatarData(valor: string): string {
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return '—';
  return formatadorData.format(data);
}

function ordenarPorNome(lista: ProfessorItem[]): ProfessorItem[] {
  return [...lista].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

function obterMensagemErro(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) {
    return error.message;
  }
  return fallback;
}

export function ProfessoresSection() {
  const [professores, setProfessores] = useState<ProfessorItem[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erroCarregamento, setErroCarregamento] = useState<string | null>(null);
  const [feedbackSucesso, setFeedbackSucesso] = useState<string | null>(null);

  const [busca, setBusca] = useState('');
  const [filtroStatus, setFiltroStatus] = useState<FiltroStatus>('todos');

  // Modal de criação de professor
  const [modalNovoAberto, setModalNovoAberto] = useState(false);
  const [nomeNovo, setNomeNovo] = useState('');
  const [emailNovo, setEmailNovo] = useState('');
  const [errosNovo, setErrosNovo] = useState<ErrosNovoProfessor>({});
  const [erroNovoGeral, setErroNovoGeral] = useState<string | null>(null);
  const [criando, setCriando] = useState(false);

  // Modal de confirmação de reset de senha
  const [professorParaReset, setProfessorParaReset] = useState<ProfessorItem | null>(null);
  const [resetando, setResetando] = useState(false);
  const [erroReset, setErroReset] = useState<string | null>(null);

  // Modal de confirmação de desativação / reativação
  const [professorParaStatus, setProfessorParaStatus] = useState<ProfessorItem | null>(null);
  const [alterandoStatus, setAlterandoStatus] = useState(false);
  const [erroStatus, setErroStatus] = useState<string | null>(null);

  // Modal de exibição única de senha temporária
  const [senhaTemporariaDialog, setSenhaTemporariaDialog] =
    useState<SenhaTemporariaDialogState | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function carregarInicial() {
      try {
        const dados = await apiRequest<ProfessorItem[]>('/api/v1/usuarios/professores', {
          signal: controller.signal,
        });
        setProfessores(dados);
        setErroCarregamento(null);
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setErroCarregamento(
          obterMensagemErro(
            error,
            'Não foi possível carregar a lista de professores. Tente novamente.'
          )
        );
      } finally {
        if (!controller.signal.aborted) {
          setCarregando(false);
        }
      }
    }

    void carregarInicial();

    return () => {
      controller.abort();
    };
  }, []);

  async function recarregarLista() {
    setCarregando(true);
    setErroCarregamento(null);

    try {
      const dados = await apiRequest<ProfessorItem[]>('/api/v1/usuarios/professores');
      setProfessores((anteriores) => {
        const mapaTrocaPendente = new Map<string, boolean>();
        for (const item of anteriores) {
          if (typeof item.precisaTrocarSenha === 'boolean') {
            mapaTrocaPendente.set(item.id, item.precisaTrocarSenha);
          }
        }

        return dados.map((item) => {
          if (typeof item.precisaTrocarSenha === 'boolean') {
            return item;
          }
          const conhecido = mapaTrocaPendente.get(item.id);
          return typeof conhecido === 'boolean'
            ? { ...item, precisaTrocarSenha: conhecido }
            : item;
        });
      });
    } catch (error) {
      setErroCarregamento(
        obterMensagemErro(
          error,
          'Não foi possível atualizar a lista de professores. Tente novamente.'
        )
      );
    } finally {
      setCarregando(false);
    }
  }

  const totalProfessores = professores.length;
  const totalAtivos = useMemo(
    () => professores.filter((professor) => professor.ativo).length,
    [professores]
  );

  const professoresFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();

    return professores.filter((professor) => {
      if (filtroStatus === 'ativos' && !professor.ativo) return false;
      if (filtroStatus === 'inativos' && professor.ativo) return false;

      if (!termo) return true;

      const nomeMatch = professor.nome.toLowerCase().includes(termo);
      const emailMatch = (professor.email ?? '').toLowerCase().includes(termo);
      return nomeMatch || emailMatch;
    });
  }, [professores, busca, filtroStatus]);

  function abrirModalNovo() {
    setNomeNovo('');
    setEmailNovo('');
    setErrosNovo({});
    setErroNovoGeral(null);
    setModalNovoAberto(true);
  }

  function fecharModalNovo() {
    if (criando) return;
    setModalNovoAberto(false);
  }

  async function handleCriarProfessor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErroNovoGeral(null);

    const parsed = criarProfessorSchema.safeParse({
      nome: nomeNovo,
      email: emailNovo,
    });

    if (!parsed.success) {
      const novosErros: ErrosNovoProfessor = {};
      for (const issue of parsed.error.issues) {
        const campo = issue.path[0];
        if (campo === 'nome' && !novosErros.nome) {
          novosErros.nome = issue.message;
        } else if (campo === 'email' && !novosErros.email) {
          novosErros.email = issue.message;
        }
      }
      setErrosNovo(novosErros);
      return;
    }

    setErrosNovo({});
    setCriando(true);

    try {
      const resultado = await apiRequest<CriarProfessorResponse>(
        '/api/v1/usuarios/professores',
        {
          method: 'POST',
          body: parsed.data,
        }
      );

      setProfessores((anteriores) => ordenarPorNome([...anteriores, resultado.usuario]));
      setModalNovoAberto(false);
      setNomeNovo('');
      setEmailNovo('');
      setFeedbackSucesso(`Professor ${resultado.usuario.nome} cadastrado com sucesso.`);
      setSenhaTemporariaDialog({
        titulo: 'Professor cadastrado',
        nomeUsuario: resultado.usuario.nome,
        email: resultado.usuario.email ?? parsed.data.email,
        senhaTemporaria: resultado.senhaTemporaria,
      });
    } catch (error) {
      setErroNovoGeral(
        obterMensagemErro(error, 'Não foi possível cadastrar o professor. Tente novamente.')
      );
    } finally {
      setCriando(false);
    }
  }

  async function handleConfirmarResetSenha() {
    if (!professorParaReset) return;

    setResetando(true);
    setErroReset(null);

    try {
      const resultado = await apiRequest<ResetarSenhaResponse>(
        `/api/v1/usuarios/${professorParaReset.id}/reset-senha`,
        {
          method: 'POST',
        }
      );

      const alvo = professorParaReset;
      setProfessores((anteriores) =>
        anteriores.map((item) =>
          item.id === alvo.id ? { ...item, precisaTrocarSenha: true } : item
        )
      );
      setProfessorParaReset(null);
      setFeedbackSucesso(`Nova senha temporária gerada para ${alvo.nome}.`);
      setSenhaTemporariaDialog({
        titulo: 'Senha temporária redefinida',
        nomeUsuario: alvo.nome,
        email: alvo.email ?? 'E-mail não informado',
        senhaTemporaria: resultado.senhaTemporaria,
      });
    } catch (error) {
      setErroReset(
        obterMensagemErro(
          error,
          'Não foi possível redefinir a senha do professor. Tente novamente.'
        )
      );
    } finally {
      setResetando(false);
    }
  }

  async function handleConfirmarAlterarStatus() {
    if (!professorParaStatus) return;

    const proximoStatus = !professorParaStatus.ativo;
    setAlterandoStatus(true);
    setErroStatus(null);

    try {
      const atualizado = await apiRequest<ProfessorItem>(
        `/api/v1/usuarios/${professorParaStatus.id}/status`,
        {
          method: 'PATCH',
          body: { ativo: proximoStatus },
        }
      );

      setProfessores((anteriores) =>
        anteriores.map((item) =>
          item.id === atualizado.id
            ? {
                ...item,
                ativo: atualizado.ativo,
                precisaTrocarSenha:
                  typeof atualizado.precisaTrocarSenha === 'boolean'
                    ? atualizado.precisaTrocarSenha
                    : item.precisaTrocarSenha,
              }
            : item
        )
      );

      setFeedbackSucesso(
        proximoStatus
          ? `Conta de ${professorParaStatus.nome} reativada com sucesso.`
          : `Conta de ${professorParaStatus.nome} desativada com sucesso.`
      );
      setProfessorParaStatus(null);
    } catch (error) {
      setErroStatus(
        obterMensagemErro(
          error,
          'Não foi possível atualizar o status do professor. Tente novamente.'
        )
      );
    } finally {
      setAlterandoStatus(false);
    }
  }

  const temFiltroAtivo = busca.trim().length > 0 || filtroStatus !== 'todos';

  const resumoContagem =
    totalProfessores === 0
      ? 'Nenhum professor cadastrado'
      : `${totalProfessores} ${totalProfessores === 1 ? 'professor' : 'professores'} · ${totalAtivos} ${totalAtivos === 1 ? 'ativo' : 'ativos'}`;

  return (
    <section aria-label="Gestão de professores" className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-zinc-900">Professores</h2>
          <p className="text-sm text-zinc-500">
            {carregando ? 'Carregando registros...' : resumoContagem}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={recarregarLista}
            loading={carregando}
          >
            Atualizar
          </Button>
          <Button type="button" size="sm" onClick={abrirModalNovo}>
            Novo professor
          </Button>
        </div>
      </div>

      {feedbackSucesso && <Alert variant="success">{feedbackSucesso}</Alert>}
      {erroCarregamento && <Alert variant="error">{erroCarregamento}</Alert>}

      <Card>
        <div className="grid gap-3 border-b border-zinc-100 p-4 sm:grid-cols-[1fr_180px] sm:items-end">
          <Input
            label="Buscar"
            placeholder="Filtrar por nome ou e-mail..."
            value={busca}
            onChange={(event) => setBusca(event.target.value)}
            disabled={carregando && professores.length === 0}
          />
          <Select
            label="Status"
            value={filtroStatus}
            onChange={(event) => setFiltroStatus(event.target.value as FiltroStatus)}
            disabled={carregando && professores.length === 0}
          >
            <option value="todos">Todos</option>
            <option value="ativos">Ativos</option>
            <option value="inativos">Inativos</option>
          </Select>
        </div>

        {carregando && professores.length === 0 ? (
          <CardContent className="py-12 text-center text-sm text-zinc-500">
            Carregando lista de professores...
          </CardContent>
        ) : professores.length === 0 ? (
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <p className="text-sm font-medium text-zinc-900">
              Nenhum professor cadastrado ainda.
            </p>
            <p className="max-w-sm text-sm text-zinc-500">
              Cadastre o primeiro docente para gerar as credenciais de acesso inicial.
            </p>
            <Button type="button" size="sm" onClick={abrirModalNovo}>
              Novo professor
            </Button>
          </CardContent>
        ) : professoresFiltrados.length === 0 ? (
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <p className="text-sm font-medium text-zinc-900">
              Nenhum professor encontrado com os filtros aplicados.
            </p>
            {temFiltroAtivo && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setBusca('');
                  setFiltroStatus('todos');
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
                    <th className="px-6 py-3 font-medium">Nome</th>
                    <th className="px-4 py-3 font-medium">E-mail</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Cadastro</th>
                    <th className="px-6 py-3 text-right font-medium">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {professoresFiltrados.map((professor) => (
                    <tr key={professor.id} className="hover:bg-zinc-50/70">
                      <td className="px-6 py-3.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-zinc-900">{professor.nome}</span>
                          {professor.precisaTrocarSenha === true && (
                            <Badge variant="warning">Primeiro acesso pendente</Badge>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-zinc-600">
                        {professor.email ?? '—'}
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge variant={professor.ativo ? 'success' : 'neutral'}>
                          {professor.ativo ? 'Ativo' : 'Inativo'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5 text-zinc-500">
                        {formatarData(professor.createdAt)}
                      </td>
                      <td className="px-6 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setErroReset(null);
                              setProfessorParaReset(professor);
                            }}
                          >
                            Resetar senha
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className={
                              professor.ativo
                                ? 'text-red-700 hover:bg-red-50 hover:text-red-800'
                                : 'text-zinc-700'
                            }
                            onClick={() => {
                              setErroStatus(null);
                              setProfessorParaStatus(professor);
                            }}
                          >
                            {professor.ativo ? 'Desativar' : 'Reativar'}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Lista empilhada para telas menores */}
            <ul className="divide-y divide-zinc-100 md:hidden">
              {professoresFiltrados.map((professor) => (
                <li key={professor.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <p className="truncate font-medium text-zinc-900">{professor.nome}</p>
                      <p className="truncate text-sm text-zinc-600">
                        {professor.email ?? '—'}
                      </p>
                    </div>
                    <Badge variant={professor.ativo ? 'success' : 'neutral'}>
                      {professor.ativo ? 'Ativo' : 'Inativo'}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                    <span>Cadastrado em {formatarData(professor.createdAt)}</span>
                    {professor.precisaTrocarSenha === true && (
                      <Badge variant="warning">Primeiro acesso pendente</Badge>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setErroReset(null);
                        setProfessorParaReset(professor);
                      }}
                    >
                      Resetar senha
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className={
                        professor.ativo
                          ? 'text-red-700 hover:bg-red-50 hover:text-red-800'
                          : 'text-zinc-700'
                      }
                      onClick={() => {
                        setErroStatus(null);
                        setProfessorParaStatus(professor);
                      }}
                    >
                      {professor.ativo ? 'Desativar' : 'Reativar'}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      {/* Modal: Novo professor */}
      <Modal
        open={modalNovoAberto}
        onClose={fecharModalNovo}
        closeable={!criando}
        title="Novo professor"
        description="Cadastre o docente para gerar uma senha temporária de primeiro acesso."
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={fecharModalNovo}
              disabled={criando}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              form={FORM_NOVO_PROFESSOR_ID}
              loading={criando}
            >
              {criando ? 'Cadastrando...' : 'Cadastrar professor'}
            </Button>
          </>
        }
      >
        <form
          id={FORM_NOVO_PROFESSOR_ID}
          onSubmit={handleCriarProfessor}
          noValidate
          className="space-y-4"
        >
          {erroNovoGeral && <Alert variant="error">{erroNovoGeral}</Alert>}

          <Input
            label="Nome completo"
            name="nome"
            type="text"
            autoFocus
            placeholder="Ex.: Maria Clara Souza"
            value={nomeNovo}
            onChange={(event) => {
              setNomeNovo(event.target.value);
              if (errosNovo.nome) {
                setErrosNovo((prev) => ({ ...prev, nome: undefined }));
              }
            }}
            error={errosNovo.nome}
            disabled={criando}
          />

          <Input
            label="E-mail institucional"
            name="email"
            type="email"
            placeholder="professor@escola.edu.br"
            hint="Este e-mail será utilizado pelo professor para entrar na plataforma e recuperar a senha."
            value={emailNovo}
            onChange={(event) => {
              setEmailNovo(event.target.value);
              if (errosNovo.email) {
                setErrosNovo((prev) => ({ ...prev, email: undefined }));
              }
            }}
            error={errosNovo.email}
            disabled={criando}
          />
        </form>
      </Modal>

      {/* Modal: Confirmar reset de senha */}
      <Modal
        open={professorParaReset !== null}
        onClose={() => {
          if (!resetando) setProfessorParaReset(null);
        }}
        closeable={!resetando}
        title="Resetar senha do professor"
        description={
          professorParaReset
            ? `Gerar uma nova senha temporária para ${professorParaReset.nome}.`
            : undefined
        }
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setProfessorParaReset(null)}
              disabled={resetando}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={handleConfirmarResetSenha}
              loading={resetando}
            >
              {resetando ? 'Gerando senha...' : 'Gerar nova senha'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {erroReset && <Alert variant="error">{erroReset}</Alert>}
          <p className="text-sm text-zinc-600">
            A senha atual deixará de funcionar imediatamente e o professor precisará definir
            uma nova senha pessoal no próximo acesso.
          </p>
        </div>
      </Modal>

      {/* Modal: Confirmar desativação / reativação */}
      <Modal
        open={professorParaStatus !== null}
        onClose={() => {
          if (!alterandoStatus) setProfessorParaStatus(null);
        }}
        closeable={!alterandoStatus}
        title={
          professorParaStatus?.ativo
            ? 'Desativar conta do professor'
            : 'Reativar conta do professor'
        }
        description={
          professorParaStatus
            ? `${professorParaStatus.nome} (${professorParaStatus.email ?? 'sem e-mail'})`
            : undefined
        }
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setProfessorParaStatus(null)}
              disabled={alterandoStatus}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant={professorParaStatus?.ativo ? 'danger' : 'primary'}
              onClick={handleConfirmarAlterarStatus}
              loading={alterandoStatus}
            >
              {alterandoStatus
                ? 'Salvando...'
                : professorParaStatus?.ativo
                  ? 'Desativar conta'
                  : 'Reativar conta'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {erroStatus && <Alert variant="error">{erroStatus}</Alert>}
          {professorParaStatus?.ativo ? (
            <Alert variant="warning">
              Ao desativar esta conta, o professor ficará impedido de fazer login na plataforma
              até ser reativado. Turmas e registros históricos serão mantidos.
            </Alert>
          ) : (
            <Alert variant="info">
              Ao reativar esta conta, o professor voltará a ter permissão de entrada na
              plataforma com suas credenciais atuais.
            </Alert>
          )}
        </div>
      </Modal>

      {/* Modal: Senha temporária (exibição única) */}
      {senhaTemporariaDialog && (
        <SenhaTemporariaModal
          open
          onClose={() => setSenhaTemporariaDialog(null)}
          titulo={senhaTemporariaDialog.titulo}
          nomeUsuario={senhaTemporariaDialog.nomeUsuario}
          identificadorLabel="E-mail institucional"
          identificadorValor={senhaTemporariaDialog.email}
          senhaTemporaria={senhaTemporariaDialog.senhaTemporaria}
        />
      )}
    </section>
  );
}
