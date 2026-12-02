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
import { matricularAlunoSchema } from '@/src/modules/matriculas/schema';
import { criarAlunoSchema } from '@/src/modules/usuarios/schema';

export type MatriculaStatus = 'ativa' | 'concluida' | 'trancada' | 'removida';

export interface AlunoTurmaItem {
  matriculaId: string;
  status: MatriculaStatus;
  matriculadoEm: string;
  alunoId: string;
  nome: string;
  login: string | null;
  email: string | null;
  ativo: boolean;
  precisaTrocarSenha: boolean;
}

interface CriarAlunoResponse {
  usuario: {
    id: string;
    nome: string;
    login: string | null;
    email: string | null;
  };
  senhaTemporaria: string;
}

interface ResetarSenhaResponse {
  usuarioId: string;
  senhaTemporaria: string;
}

interface SenhaTemporariaState {
  titulo: string;
  nomeUsuario: string;
  identificadorLabel: string;
  identificadorValor: string;
  senhaTemporaria: string;
}

interface ErrosNovoAluno {
  nome?: string;
  login?: string;
  email?: string;
  geral?: string;
}

interface AlunosTabProps {
  turmaId: string;
}

type FiltroMatricula = 'todos' | 'ativas' | 'encerradas';

const FORM_NOVO_ALUNO_ID = 'form-novo-aluno-turma';
const FORM_MATRICULAR_EXISTENTE_ID = 'form-matricular-existente';

const STATUS_MATRICULA_BADGE: Record<
  MatriculaStatus,
  { label: string; variant: 'success' | 'neutral' | 'warning' | 'danger' }
> = {
  ativa: { label: 'Ativa', variant: 'success' },
  concluida: { label: 'Concluída', variant: 'neutral' },
  trancada: { label: 'Trancada', variant: 'warning' },
  removida: { label: 'Removida', variant: 'danger' },
};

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

function obterMensagemErro(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) {
    return error.message;
  }
  return fallback;
}

export function AlunosTab({ turmaId }: AlunosTabProps) {
  const [alunos, setAlunos] = useState<AlunoTurmaItem[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [feedbackSucesso, setFeedbackSucesso] = useState<string | null>(null);

  const [busca, setBusca] = useState('');
  const [filtroMatricula, setFiltroMatricula] = useState<FiltroMatricula>('todos');
  const [reativandoAlunoId, setReativandoAlunoId] = useState<string | null>(null);

  // Modal: Novo aluno
  const [modalNovoAberto, setModalNovoAberto] = useState(false);
  const [nomeNovo, setNomeNovo] = useState('');
  const [loginNovo, setLoginNovo] = useState('');
  const [emailNovo, setEmailNovo] = useState('');
  const [errosNovo, setErrosNovo] = useState<ErrosNovoAluno>({});
  const [erroNovoModal, setErroNovoModal] = useState<string | null>(null);
  const [criandoAluno, setCriandoAluno] = useState(false);

  // Modal: Matricular existente (via UUID)
  const [modalExistenteAberto, setModalExistenteAberto] = useState(false);
  const [alunoIdExistente, setAlunoIdExistente] = useState('');
  const [erroExistenteCampo, setErroExistenteCampo] = useState<string | undefined>(undefined);
  const [erroExistenteModal, setErroExistenteModal] = useState<string | null>(null);
  const [matriculandoExistente, setMatriculandoExistente] = useState(false);

  // Modal: Resetar senha
  const [alunoParaReset, setAlunoParaReset] = useState<AlunoTurmaItem | null>(null);
  const [resetandoSenha, setResetandoSenha] = useState(false);
  const [erroReset, setErroReset] = useState<string | null>(null);

  // Modal: Encerrar / Remover matrícula
  const [alunoParaEncerrar, setAlunoParaEncerrar] = useState<AlunoTurmaItem | null>(null);
  const [statusDestino, setStatusDestino] = useState<'removida' | 'trancada' | 'concluida'>(
    'removida'
  );
  const [encerrandoMatricula, setEncerrandoMatricula] = useState(false);
  const [erroEncerrar, setErroEncerrar] = useState<string | null>(null);

  // Modal: Senha temporária
  const [senhaModal, setSenhaModal] = useState<SenhaTemporariaState | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function carregar() {
      try {
        const dados = await apiRequest<AlunoTurmaItem[]>(
          `/api/v1/turmas/${turmaId}/alunos`,
          { signal: controller.signal }
        );
        setAlunos(dados);
        setErro(null);
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setErro(
          obterMensagemErro(
            error,
            'Não foi possível carregar os alunos da turma. Tente novamente.'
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
  }, [turmaId]);

  async function recarregar() {
    setCarregando(true);
    setErro(null);

    try {
      const dados = await apiRequest<AlunoTurmaItem[]>(`/api/v1/turmas/${turmaId}/alunos`);
      setAlunos(dados);
    } catch (error) {
      setErro(
        obterMensagemErro(
          error,
          'Não foi possível atualizar a lista de alunos. Tente novamente.'
        )
      );
    } finally {
      setCarregando(false);
    }
  }

  const totalAtivos = useMemo(
    () => alunos.filter((item) => item.status === 'ativa').length,
    [alunos]
  );

  const alunosFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();

    return alunos.filter((item) => {
      if (filtroMatricula === 'ativas' && item.status !== 'ativa') return false;
      if (filtroMatricula === 'encerradas' && item.status === 'ativa') return false;

      if (!termo) return true;

      return (
        item.nome.toLowerCase().includes(termo) ||
        (item.login ?? '').toLowerCase().includes(termo) ||
        (item.email ?? '').toLowerCase().includes(termo)
      );
    });
  }, [alunos, busca, filtroMatricula]);

  function abrirModalNovoAluno() {
    setNomeNovo('');
    setLoginNovo('');
    setEmailNovo('');
    setErrosNovo({});
    setErroNovoModal(null);
    setModalNovoAberto(true);
  }

  function abrirModalExistente() {
    setAlunoIdExistente('');
    setErroExistenteCampo(undefined);
    setErroExistenteModal(null);
    setModalExistenteAberto(true);
  }

  async function handleCriarAluno(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErroNovoModal(null);

    const payload = {
      nome: nomeNovo,
      login: loginNovo.trim() ? loginNovo : undefined,
      email: emailNovo.trim() ? emailNovo : undefined,
      turmaId,
    };

    const parsed = criarAlunoSchema.safeParse(payload);
    if (!parsed.success) {
      const novosErros: ErrosNovoAluno = {};
      for (const issue of parsed.error.issues) {
        const campo = issue.path[0];
        if (campo === 'nome' && !novosErros.nome) novosErros.nome = issue.message;
        else if (campo === 'login' && !novosErros.login) novosErros.login = issue.message;
        else if (campo === 'email' && !novosErros.email) novosErros.email = issue.message;
        else if (!novosErros.geral) novosErros.geral = issue.message;
      }
      setErrosNovo(novosErros);
      if (novosErros.geral) {
        setErroNovoModal(novosErros.geral);
      }
      return;
    }

    setErrosNovo({});
    setCriandoAluno(true);

    try {
      const resultado = await apiRequest<CriarAlunoResponse>('/api/v1/usuarios/alunos', {
        method: 'POST',
        body: parsed.data,
      });

      setModalNovoAberto(false);
      setFeedbackSucesso(`Aluno ${resultado.usuario.nome} cadastrado e matriculado na turma.`);

      const usaLogin = Boolean(resultado.usuario.login);
      setSenhaModal({
        titulo: 'Aluno cadastrado',
        nomeUsuario: resultado.usuario.nome,
        identificadorLabel: usaLogin ? 'Login de acesso' : 'E-mail de acesso',
        identificadorValor:
          resultado.usuario.login ?? resultado.usuario.email ?? 'Não informado',
        senhaTemporaria: resultado.senhaTemporaria,
      });

      await recarregar();
    } catch (error) {
      setErroNovoModal(
        obterMensagemErro(error, 'Não foi possível cadastrar o aluno. Tente novamente.')
      );
    } finally {
      setCriandoAluno(false);
    }
  }

  async function handleMatricularExistente(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErroExistenteModal(null);

    const parsed = matricularAlunoSchema.safeParse({
      turmaId,
      alunoId: alunoIdExistente.trim(),
    });

    if (!parsed.success) {
      setErroExistenteCampo(parsed.error.issues[0]?.message ?? 'Informe um ID válido.');
      return;
    }

    setErroExistenteCampo(undefined);
    setMatriculandoExistente(true);

    try {
      await apiRequest(`/api/v1/turmas/${turmaId}/alunos`, {
        method: 'POST',
        body: { alunoId: parsed.data.alunoId },
      });

      setModalExistenteAberto(false);
      setFeedbackSucesso('Matrícula realizada com sucesso.');
      await recarregar();
    } catch (error) {
      setErroExistenteModal(
        obterMensagemErro(
          error,
          'Não foi possível matricular o aluno informado. Verifique o ID e tente novamente.'
        )
      );
    } finally {
      setMatriculandoExistente(false);
    }
  }

  async function handleConfirmarResetSenha() {
    if (!alunoParaReset) return;

    setResetandoSenha(true);
    setErroReset(null);

    try {
      const resultado = await apiRequest<ResetarSenhaResponse>(
        `/api/v1/usuarios/${alunoParaReset.alunoId}/reset-senha`,
        { method: 'POST' }
      );

      const alvo = alunoParaReset;
      setAlunos((anteriores) =>
        anteriores.map((item) =>
          item.alunoId === alvo.alunoId ? { ...item, precisaTrocarSenha: true } : item
        )
      );
      setAlunoParaReset(null);
      setFeedbackSucesso(`Nova senha temporária gerada para ${alvo.nome}.`);

      const usaLogin = Boolean(alvo.login);
      setSenhaModal({
        titulo: 'Senha temporária redefinida',
        nomeUsuario: alvo.nome,
        identificadorLabel: usaLogin ? 'Login de acesso' : 'E-mail de acesso',
        identificadorValor: alvo.login ?? alvo.email ?? 'Não informado',
        senhaTemporaria: resultado.senhaTemporaria,
      });
    } catch (error) {
      setErroReset(
        obterMensagemErro(
          error,
          'Não foi possível redefinir a senha do aluno. Tente novamente.'
        )
      );
    } finally {
      setResetandoSenha(false);
    }
  }

  async function handleConfirmarEncerrarMatricula() {
    if (!alunoParaEncerrar) return;

    setEncerrandoMatricula(true);
    setErroEncerrar(null);

    try {
      await apiRequest(`/api/v1/turmas/${turmaId}/alunos/${alunoParaEncerrar.alunoId}`, {
        method: 'PATCH',
        body: { status: statusDestino },
      });

      const alvo = alunoParaEncerrar;
      setAlunos((anteriores) =>
        anteriores.map((item) =>
          item.alunoId === alvo.alunoId ? { ...item, status: statusDestino } : item
        )
      );
      setAlunoParaEncerrar(null);
      setFeedbackSucesso(`Matrícula de ${alvo.nome} atualizada para "${STATUS_MATRICULA_BADGE[statusDestino].label}".`);
    } catch (error) {
      setErroEncerrar(
        obterMensagemErro(
          error,
          'Não foi possível atualizar a matrícula do aluno. Tente novamente.'
        )
      );
    } finally {
      setEncerrandoMatricula(false);
    }
  }

  async function handleReativarMatricula(aluno: AlunoTurmaItem) {
    setReativandoAlunoId(aluno.alunoId);
    setErro(null);

    try {
      await apiRequest(`/api/v1/turmas/${turmaId}/alunos/${aluno.alunoId}`, {
        method: 'PATCH',
        body: { status: 'ativa' },
      });

      setAlunos((anteriores) =>
        anteriores.map((item) =>
          item.alunoId === aluno.alunoId ? { ...item, status: 'ativa' } : item
        )
      );
      setFeedbackSucesso(`Matrícula de ${aluno.nome} reativada.`);
    } catch (error) {
      setErro(
        obterMensagemErro(
          error,
          'Não foi possível reativar a matrícula do aluno. Tente novamente.'
        )
      );
    } finally {
      setReativandoAlunoId(null);
    }
  }

  return (
    <section aria-label="Alunos matriculados" className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-zinc-900">Alunos</h2>
          <p className="text-sm text-zinc-500">
            {carregando
              ? 'Carregando alunos...'
              : `${alunos.length} ${alunos.length === 1 ? 'registro' : 'registros'} · ${totalAtivos} ${totalAtivos === 1 ? 'matrícula ativa' : 'matrículas ativas'}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={recarregar}
            loading={carregando}
          >
            Atualizar
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={abrirModalExistente}
          >
            Matricular existente
          </Button>
          <Button type="button" size="sm" onClick={abrirModalNovoAluno}>
            Novo aluno
          </Button>
        </div>
      </div>

      {feedbackSucesso && <Alert variant="success">{feedbackSucesso}</Alert>}
      {erro && <Alert variant="error">{erro}</Alert>}

      <Card>
        <div className="grid gap-3 border-b border-zinc-100 p-4 sm:grid-cols-[1fr_200px] sm:items-end">
          <Input
            label="Buscar aluno"
            placeholder="Nome, login ou e-mail..."
            value={busca}
            onChange={(event) => setBusca(event.target.value)}
            disabled={carregando && alunos.length === 0}
          />
          <Select
            label="Matrícula"
            value={filtroMatricula}
            onChange={(event) => setFiltroMatricula(event.target.value as FiltroMatricula)}
            disabled={carregando && alunos.length === 0}
          >
            <option value="todos">Todas</option>
            <option value="ativas">Ativas</option>
            <option value="encerradas">Encerradas / Removidas</option>
          </Select>
        </div>

        {carregando && alunos.length === 0 ? (
          <CardContent className="py-12 text-center text-sm text-zinc-500">
            Carregando alunos da turma...
          </CardContent>
        ) : alunos.length === 0 ? (
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <p className="text-sm font-medium text-zinc-900">
              Nenhum aluno matriculado nesta turma.
            </p>
            <p className="max-w-sm text-sm text-zinc-500">
              Cadastre um novo aluno para gerar login e senha temporária automaticamente.
            </p>
            <Button type="button" size="sm" onClick={abrirModalNovoAluno}>
              Novo aluno
            </Button>
          </CardContent>
        ) : alunosFiltrados.length === 0 ? (
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <p className="text-sm font-medium text-zinc-900">
              Nenhum aluno encontrado com os filtros aplicados.
            </p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setBusca('');
                setFiltroMatricula('todos');
              }}
            >
              Limpar filtros
            </Button>
          </CardContent>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-zinc-100 text-xs font-medium text-zinc-500">
                    <th className="px-6 py-3 font-medium">Aluno</th>
                    <th className="px-4 py-3 font-medium">Login / E-mail</th>
                    <th className="px-4 py-3 font-medium">Matrícula</th>
                    <th className="px-4 py-3 font-medium">Desde</th>
                    <th className="px-6 py-3 text-right font-medium">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {alunosFiltrados.map((aluno) => {
                    const statusBadge = STATUS_MATRICULA_BADGE[aluno.status];
                    const reativando = reativandoAlunoId === aluno.alunoId;

                    return (
                      <tr key={aluno.matriculaId} className="hover:bg-zinc-50/70">
                        <td className="px-6 py-3.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium text-zinc-900">{aluno.nome}</span>
                            {aluno.precisaTrocarSenha && (
                              <Badge variant="warning">Primeiro acesso pendente</Badge>
                            )}
                            {!aluno.ativo && <Badge variant="danger">Conta inativa</Badge>}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-zinc-600">
                          {aluno.login && (
                            <p className="font-mono text-xs text-zinc-800">{aluno.login}</p>
                          )}
                          {aluno.email && <p className="text-xs text-zinc-500">{aluno.email}</p>}
                          {!aluno.login && !aluno.email && <span>—</span>}
                        </td>
                        <td className="px-4 py-3.5">
                          <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
                        </td>
                        <td className="px-4 py-3.5 text-zinc-500">
                          {formatarData(aluno.matriculadoEm)}
                        </td>
                        <td className="px-6 py-3.5">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                setErroReset(null);
                                setAlunoParaReset(aluno);
                              }}
                            >
                              Resetar senha
                            </Button>

                            {aluno.status === 'ativa' ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="text-red-700 hover:bg-red-50 hover:text-red-800"
                                onClick={() => {
                                  setErroEncerrar(null);
                                  setStatusDestino('removida');
                                  setAlunoParaEncerrar(aluno);
                                }}
                              >
                                Encerrar
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                loading={reativando}
                                onClick={() => handleReativarMatricula(aluno)}
                              >
                                Reativar
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <ul className="divide-y divide-zinc-100 md:hidden">
              {alunosFiltrados.map((aluno) => {
                const statusBadge = STATUS_MATRICULA_BADGE[aluno.status];
                const reativando = reativandoAlunoId === aluno.alunoId;

                return (
                  <li key={aluno.matriculaId} className="space-y-2.5 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-zinc-900">{aluno.nome}</p>
                        {aluno.login && (
                          <p className="font-mono text-xs text-zinc-600">{aluno.login}</p>
                        )}
                        {aluno.email && (
                          <p className="truncate text-xs text-zinc-500">{aluno.email}</p>
                        )}
                      </div>
                      <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                      <span>Matriculado em {formatarData(aluno.matriculadoEm)}</span>
                      {aluno.precisaTrocarSenha && (
                        <Badge variant="warning">Primeiro acesso pendente</Badge>
                      )}
                      {!aluno.ativo && <Badge variant="danger">Conta inativa</Badge>}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setErroReset(null);
                          setAlunoParaReset(aluno);
                        }}
                      >
                        Resetar senha
                      </Button>

                      {aluno.status === 'ativa' ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-red-700 hover:bg-red-50 hover:text-red-800"
                          onClick={() => {
                            setErroEncerrar(null);
                            setStatusDestino('removida');
                            setAlunoParaEncerrar(aluno);
                          }}
                        >
                          Encerrar matrícula
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          loading={reativando}
                          onClick={() => handleReativarMatricula(aluno)}
                        >
                          Reativar matrícula
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Card>

      {/* Modal: Novo aluno */}
      <Modal
        open={modalNovoAberto}
        onClose={() => {
          if (!criandoAluno) setModalNovoAberto(false);
        }}
        closeable={!criandoAluno}
        title="Novo aluno"
        description="O aluno será cadastrado e matriculado automaticamente nesta turma."
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setModalNovoAberto(false)}
              disabled={criandoAluno}
            >
              Cancelar
            </Button>
            <Button type="submit" form={FORM_NOVO_ALUNO_ID} loading={criandoAluno}>
              {criandoAluno ? 'Cadastrando...' : 'Cadastrar e matricular'}
            </Button>
          </>
        }
      >
        <form
          id={FORM_NOVO_ALUNO_ID}
          onSubmit={handleCriarAluno}
          noValidate
          className="space-y-4"
        >
          {erroNovoModal && <Alert variant="error">{erroNovoModal}</Alert>}

          <Input
            label="Nome completo"
            name="nome"
            autoFocus
            placeholder="Ex.: Lucas Pereira"
            value={nomeNovo}
            onChange={(event) => {
              setNomeNovo(event.target.value);
              if (errosNovo.nome) setErrosNovo((prev) => ({ ...prev, nome: undefined }));
            }}
            error={errosNovo.nome}
            disabled={criandoAluno}
          />

          <Input
            label="Login do aluno"
            name="login"
            placeholder="Ex.: lucas.pereira"
            hint='Use letras minúsculas, números, ".", "_" ou "-". Obrigatório se não informar e-mail.'
            value={loginNovo}
            onChange={(event) => {
              setLoginNovo(event.target.value);
              if (errosNovo.login) setErrosNovo((prev) => ({ ...prev, login: undefined }));
            }}
            error={errosNovo.login}
            disabled={criandoAluno}
          />

          <Input
            label="E-mail (opcional)"
            name="email"
            type="email"
            placeholder="aluno@escola.edu.br"
            hint="Opcional para alunos que entram apenas com login escolar."
            value={emailNovo}
            onChange={(event) => {
              setEmailNovo(event.target.value);
              if (errosNovo.email) setErrosNovo((prev) => ({ ...prev, email: undefined }));
            }}
            error={errosNovo.email}
            disabled={criandoAluno}
          />
        </form>
      </Modal>

      {/* Modal: Matricular aluno existente */}
      <Modal
        open={modalExistenteAberto}
        onClose={() => {
          if (!matriculandoExistente) setModalExistenteAberto(false);
        }}
        closeable={!matriculandoExistente}
        title="Matricular aluno existente"
        description="Vincule à turma um aluno que já possui conta cadastrada na plataforma."
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setModalExistenteAberto(false)}
              disabled={matriculandoExistente}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              form={FORM_MATRICULAR_EXISTENTE_ID}
              loading={matriculandoExistente}
            >
              {matriculandoExistente ? 'Matriculando...' : 'Matricular aluno'}
            </Button>
          </>
        }
      >
        <form
          id={FORM_MATRICULAR_EXISTENTE_ID}
          onSubmit={handleMatricularExistente}
          noValidate
          className="space-y-4"
        >
          <Alert variant="info">
            Informe o identificador (UUID) do aluno já cadastrado. Caso o aluno já tenha
            passado por esta turma anteriormente, a matrícula será reativada.
          </Alert>

          {erroExistenteModal && <Alert variant="error">{erroExistenteModal}</Alert>}

          <Input
            label="ID do aluno (UUID)"
            name="alunoId"
            autoFocus
            placeholder="00000000-0000-0000-0000-000000000000"
            value={alunoIdExistente}
            onChange={(event) => {
              setAlunoIdExistente(event.target.value);
              if (erroExistenteCampo) setErroExistenteCampo(undefined);
            }}
            error={erroExistenteCampo}
            disabled={matriculandoExistente}
          />
        </form>
      </Modal>

      {/* Modal: Confirmar reset de senha */}
      <Modal
        open={alunoParaReset !== null}
        onClose={() => {
          if (!resetandoSenha) setAlunoParaReset(null);
        }}
        closeable={!resetandoSenha}
        title="Resetar senha do aluno"
        description={alunoParaReset ? `Gerar nova senha temporária para ${alunoParaReset.nome}.` : undefined}
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setAlunoParaReset(null)}
              disabled={resetandoSenha}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={handleConfirmarResetSenha}
              loading={resetandoSenha}
            >
              {resetandoSenha ? 'Gerando senha...' : 'Gerar nova senha'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {erroReset && <Alert variant="error">{erroReset}</Alert>}
          <p className="text-sm text-zinc-600">
            A senha anterior deixará de funcionar imediatamente e o aluno precisará escolher
            uma nova senha ao entrar novamente.
          </p>
        </div>
      </Modal>

      {/* Modal: Encerrar / remover matrícula */}
      <Modal
        open={alunoParaEncerrar !== null}
        onClose={() => {
          if (!encerrandoMatricula) setAlunoParaEncerrar(null);
        }}
        closeable={!encerrandoMatricula}
        title="Encerrar matrícula na turma"
        description={alunoParaEncerrar?.nome}
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setAlunoParaEncerrar(null)}
              disabled={encerrandoMatricula}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={handleConfirmarEncerrarMatricula}
              loading={encerrandoMatricula}
            >
              {encerrandoMatricula ? 'Salvando...' : 'Confirmar alteração'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {erroEncerrar && <Alert variant="error">{erroEncerrar}</Alert>}

          <Alert variant="warning">
            O aluno deixará de visualizar novas atividades desta turma. O histórico de
            entregas anteriores permanece preservado e a matrícula pode ser reativada depois.
          </Alert>

          <Select
            label="Novo status da matrícula"
            value={statusDestino}
            onChange={(event) =>
              setStatusDestino(event.target.value as 'removida' | 'trancada' | 'concluida')
            }
            disabled={encerrandoMatricula}
          >
            <option value="removida">Removida da turma</option>
            <option value="trancada">Trancada</option>
            <option value="concluida">Concluída</option>
          </Select>
        </div>
      </Modal>

      {/* Modal: Senha temporária */}
      {senhaModal && (
        <SenhaTemporariaModal
          open
          onClose={() => setSenhaModal(null)}
          titulo={senhaModal.titulo}
          nomeUsuario={senhaModal.nomeUsuario}
          identificadorLabel={senhaModal.identificadorLabel}
          identificadorValor={senhaModal.identificadorValor}
          senhaTemporaria={senhaModal.senhaTemporaria}
        />
      )}
    </section>
  );
}
