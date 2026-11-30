'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import type { SessionActor } from '@/src/core/auth';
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
} from '@/src/components/ui';
import { ApiClientError, apiRequest } from '@/src/lib/api-client';
import { criarTurmaSchema } from '@/src/modules/turmas/schema';

export interface TurmaListItem {
  id: string;
  nome: string;
  sala: string;
  periodoLetivo: string;
  professorResponsavelId: string;
  ativa: boolean;
  createdAt: string;
}

interface ProfessorOpcao {
  id: string;
  nome: string;
  email: string | null;
  ativo: boolean;
}

interface ErrosNovaTurma {
  nome?: string;
  sala?: string;
  periodoLetivo?: string;
  professorResponsavelId?: string;
}

interface ProfessorTurmasWorkspaceProps {
  actorId: string;
  actorRole: SessionActor['role'];
}

const FORM_NOVA_TURMA_ID = 'form-nova-turma';

function ordenarTurmasPorNome(lista: TurmaListItem[]): TurmaListItem[] {
  return [...lista].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

function obterMensagemErro(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) {
    return error.message;
  }
  return fallback;
}

export function ProfessorTurmasWorkspace({
  actorId,
  actorRole,
}: ProfessorTurmasWorkspaceProps) {
  const [turmas, setTurmas] = useState<TurmaListItem[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erroCarregamento, setErroCarregamento] = useState<string | null>(null);
  const [feedbackSucesso, setFeedbackSucesso] = useState<string | null>(null);
  const [busca, setBusca] = useState('');

  // Modal de nova turma
  const [modalNovaAberto, setModalNovaAberto] = useState(false);
  const [nome, setNome] = useState('');
  const [sala, setSala] = useState('');
  const [periodoLetivo, setPeriodoLetivo] = useState('');
  const [professorResponsavelId, setProfessorResponsavelId] = useState('');
  const [errosForm, setErrosForm] = useState<ErrosNovaTurma>({});
  const [erroModal, setErroModal] = useState<string | null>(null);
  const [criando, setCriando] = useState(false);

  // Lista opcional de docentes para admin selecionar responsável ao criar turma
  const [professoresAtivos, setProfessoresAtivos] = useState<ProfessorOpcao[]>([]);
  const [carregandoProfessores, setCarregandoProfessores] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    async function carregarTurmas() {
      try {
        const dados = await apiRequest<TurmaListItem[]>('/api/v1/turmas', {
          signal: controller.signal,
        });
        setTurmas(dados);
        setErroCarregamento(null);
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setErroCarregamento(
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

    void carregarTurmas();

    return () => {
      controller.abort();
    };
  }, []);

  async function recarregarTurmas() {
    setCarregando(true);
    setErroCarregamento(null);

    try {
      const dados = await apiRequest<TurmaListItem[]>('/api/v1/turmas');
      setTurmas(dados);
    } catch (error) {
      setErroCarregamento(
        obterMensagemErro(
          error,
          'Não foi possível atualizar a lista de turmas. Tente novamente.'
        )
      );
    } finally {
      setCarregando(false);
    }
  }

  async function abrirModalNovaTurma() {
    setNome('');
    setSala('');
    setPeriodoLetivo('');
    setProfessorResponsavelId('');
    setErrosForm({});
    setErroModal(null);
    setModalNovaAberto(true);

    if (actorRole === 'admin' && professoresAtivos.length === 0) {
      setCarregandoProfessores(true);
      try {
        const lista = await apiRequest<ProfessorOpcao[]>('/api/v1/usuarios/professores');
        setProfessoresAtivos(lista.filter((item) => item.ativo));
      } catch {
        // Admin pode criar a turma sob sua própria responsabilidade mesmo se a lista falhar.
      } finally {
        setCarregandoProfessores(false);
      }
    }
  }

  function fecharModalNovaTurma() {
    if (criando) return;
    setModalNovaAberto(false);
  }

  async function handleCriarTurma(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErroModal(null);

    const payload = {
      nome,
      sala,
      periodoLetivo,
      ...(actorRole === 'admin' && professorResponsavelId
        ? { professorResponsavelId }
        : {}),
    };

    const parsed = criarTurmaSchema.safeParse(payload);
    if (!parsed.success) {
      const novosErros: ErrosNovaTurma = {};
      for (const issue of parsed.error.issues) {
        const campo = issue.path[0];
        if (campo === 'nome' && !novosErros.nome) novosErros.nome = issue.message;
        else if (campo === 'sala' && !novosErros.sala) novosErros.sala = issue.message;
        else if (campo === 'periodoLetivo' && !novosErros.periodoLetivo) {
          novosErros.periodoLetivo = issue.message;
        } else if (campo === 'professorResponsavelId' && !novosErros.professorResponsavelId) {
          novosErros.professorResponsavelId = issue.message;
        }
      }
      setErrosForm(novosErros);
      return;
    }

    setErrosForm({});
    setCriando(true);

    try {
      const criada = await apiRequest<TurmaListItem>('/api/v1/turmas', {
        method: 'POST',
        body: parsed.data,
      });

      setTurmas((anteriores) => ordenarTurmasPorNome([...anteriores, criada]));
      setModalNovaAberto(false);
      setFeedbackSucesso(`Turma "${criada.nome}" criada com sucesso.`);
    } catch (error) {
      setErroModal(
        obterMensagemErro(error, 'Não foi possível criar a turma. Tente novamente.')
      );
    } finally {
      setCriando(false);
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

  const resumoTurmas =
    turmas.length === 0
      ? 'Nenhuma turma ativa disponível'
      : `${turmas.length} ${turmas.length === 1 ? 'turma ativa' : 'turmas ativas'}`;

  return (
    <section aria-label="Lista de turmas" className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-zinc-900">
            {actorRole === 'admin' ? 'Turmas ativas da escola' : 'Minhas turmas'}
          </h2>
          <p className="text-sm text-zinc-500">
            {carregando ? 'Carregando turmas...' : resumoTurmas}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={recarregarTurmas}
            loading={carregando}
          >
            Atualizar
          </Button>
          <Button type="button" size="sm" onClick={() => void abrirModalNovaTurma()}>
            Nova turma
          </Button>
        </div>
      </div>

      {feedbackSucesso && <Alert variant="success">{feedbackSucesso}</Alert>}
      {erroCarregamento && <Alert variant="error">{erroCarregamento}</Alert>}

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
            Carregando turmas...
          </CardContent>
        </Card>
      ) : turmas.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <p className="text-sm font-medium text-zinc-900">
              Nenhuma turma cadastrada ainda.
            </p>
            <p className="max-w-sm text-sm text-zinc-500">
              Crie sua primeira turma para organizar alunos, publicar atividades e revisar
              entregas.
            </p>
            <Button type="button" size="sm" onClick={() => void abrirModalNovaTurma()}>
              Nova turma
            </Button>
          </CardContent>
        </Card>
      ) : turmasFiltradas.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <p className="text-sm font-medium text-zinc-900">
              Nenhuma turma corresponde à busca informada.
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
          {turmasFiltradas.map((turma) => {
            const ehTitular = turma.professorResponsavelId === actorId;
            return (
              <Card key={turma.id} className="flex flex-col justify-between">
                <CardHeader className="space-y-2 border-b-0 pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <CardTitle as="h3" className="text-base">
                      {turma.nome}
                    </CardTitle>
                    {ehTitular ? (
                      <Badge variant="success">Titular</Badge>
                    ) : actorRole === 'professor' ? (
                      <Badge variant="neutral">Substituto</Badge>
                    ) : (
                      <Badge variant="neutral">Ativa</Badge>
                    )}
                  </div>
                  <CardDescription>
                    Sala {turma.sala} · Período {turma.periodoLetivo}
                  </CardDescription>
                </CardHeader>

                <CardContent className="border-t border-zinc-100 pt-3">
                  <Link
                    href={`/professor/turmas/${turma.id}`}
                    className="inline-flex h-9 w-full items-center justify-center rounded-lg border border-zinc-300 bg-white px-3 text-sm font-medium text-zinc-800 transition-colors hover:bg-zinc-50"
                  >
                    Gerenciar turma
                  </Link>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={modalNovaAberto}
        onClose={fecharModalNovaTurma}
        closeable={!criando}
        title="Nova turma"
        description="Preencha os dados básicos da turma para iniciar o acompanhamento."
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={fecharModalNovaTurma}
              disabled={criando}
            >
              Cancelar
            </Button>
            <Button type="submit" form={FORM_NOVA_TURMA_ID} loading={criando}>
              {criando ? 'Criando turma...' : 'Criar turma'}
            </Button>
          </>
        }
      >
        <form
          id={FORM_NOVA_TURMA_ID}
          onSubmit={handleCriarTurma}
          noValidate
          className="space-y-4"
        >
          {erroModal && <Alert variant="error">{erroModal}</Alert>}

          <Input
            label="Nome da turma"
            name="nome"
            autoFocus
            placeholder="Ex.: 9º Ano A — Informática"
            value={nome}
            onChange={(event) => {
              setNome(event.target.value);
              if (errosForm.nome) setErrosForm((prev) => ({ ...prev, nome: undefined }));
            }}
            error={errosForm.nome}
            disabled={criando}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Sala"
              name="sala"
              placeholder="Ex.: Lab 02"
              value={sala}
              onChange={(event) => {
                setSala(event.target.value);
                if (errosForm.sala) setErrosForm((prev) => ({ ...prev, sala: undefined }));
              }}
              error={errosForm.sala}
              disabled={criando}
            />

            <Input
              label="Período letivo"
              name="periodoLetivo"
              placeholder="Ex.: 2026.2"
              value={periodoLetivo}
              onChange={(event) => {
                setPeriodoLetivo(event.target.value);
                if (errosForm.periodoLetivo) {
                  setErrosForm((prev) => ({ ...prev, periodoLetivo: undefined }));
                }
              }}
              error={errosForm.periodoLetivo}
              disabled={criando}
            />
          </div>

          {actorRole === 'admin' && (
            <Select
              label="Professor responsável (opcional)"
              value={professorResponsavelId}
              onChange={(event) => {
                setProfessorResponsavelId(event.target.value);
                if (errosForm.professorResponsavelId) {
                  setErrosForm((prev) => ({ ...prev, professorResponsavelId: undefined }));
                }
              }}
              hint={
                carregandoProfessores
                  ? 'Carregando lista de professores...'
                  : 'Se não selecionar, a turma ficará inicialmente sob sua responsabilidade.'
              }
              error={errosForm.professorResponsavelId}
              disabled={criando || carregandoProfessores}
            >
              <option value="">Eu mesmo (coordenação)</option>
              {professoresAtivos.map((professor) => (
                <option key={professor.id} value={professor.id}>
                  {professor.nome}
                  {professor.email ? ` (${professor.email})` : ''}
                </option>
              ))}
            </Select>
          )}
        </form>
      </Modal>
    </section>
  );
}
