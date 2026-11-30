'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  Input,
  Modal,
  Select,
  Textarea,
} from '@/src/components/ui';
import { ApiClientError, apiRequest } from '@/src/lib/api-client';
import {
  atualizarAtividadeSchema,
  criarAtividadeSchema,
} from '@/src/modules/atividades/schema';

export type AtividadeStatus = 'rascunho' | 'publicada' | 'encerrada';

export interface AtividadeItem {
  id: string;
  turmaId: string;
  criadoPorId: string;
  titulo: string;
  descricao: string;
  dataLimite: string | null;
  permiteAtraso: boolean;
  status: AtividadeStatus;
  createdAt: string;
  updatedAt: string;
}

interface AtividadesTabProps {
  turmaId: string;
}

interface ErrosAtividadeForm {
  titulo?: string;
  descricao?: string;
  dataLimite?: string;
  status?: string;
}

const FORM_ATIVIDADE_ID = 'form-atividade-turma';

const STATUS_BADGE: Record<
  AtividadeStatus,
  { label: string; variant: 'neutral' | 'success' | 'warning' }
> = {
  rascunho: { label: 'Rascunho', variant: 'neutral' },
  publicada: { label: 'Publicada', variant: 'success' },
  encerrada: { label: 'Encerrada', variant: 'warning' },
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

function isoParaDatetimeLocal(iso: string | null): string {
  if (!iso) return '';
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${data.getFullYear()}-${pad(data.getMonth() + 1)}-${pad(data.getDate())}T${pad(data.getHours())}:${pad(data.getMinutes())}`;
}

function datetimeLocalParaIso(valor: string): string | null {
  const limpo = valor.trim();
  if (!limpo) return null;
  const data = new Date(limpo);
  if (Number.isNaN(data.getTime())) return null;
  return data.toISOString();
}

function obterMensagemErro(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) {
    return error.message;
  }
  return fallback;
}

export function AtividadesTab({ turmaId }: AtividadesTabProps) {
  const [atividades, setAtividades] = useState<AtividadeItem[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [feedbackSucesso, setFeedbackSucesso] = useState<string | null>(null);
  const [atualizandoStatusId, setAtualizandoStatusId] = useState<string | null>(null);

  // Modal criar / editar atividade
  const [modalFormAberto, setModalFormAberto] = useState(false);
  const [atividadeEditando, setAtividadeEditando] = useState<AtividadeItem | null>(null);
  const [titulo, setTitulo] = useState('');
  const [descricao, setDescricao] = useState('');
  const [dataLimiteInput, setDataLimiteInput] = useState('');
  const [permiteAtraso, setPermiteAtraso] = useState(true);
  const [statusForm, setStatusForm] = useState<AtividadeStatus>('publicada');
  const [errosForm, setErrosForm] = useState<ErrosAtividadeForm>({});
  const [erroModal, setErroModal] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  // Modal arquivar atividade
  const [atividadeParaArquivar, setAtividadeParaArquivar] =
    useState<AtividadeItem | null>(null);
  const [arquivando, setArquivando] = useState(false);
  const [erroArquivar, setErroArquivar] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function carregar() {
      try {
        const dados = await apiRequest<AtividadeItem[]>(
          `/api/v1/turmas/${turmaId}/atividades`,
          { signal: controller.signal }
        );
        setAtividades(dados);
        setErro(null);
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setErro(
          obterMensagemErro(
            error,
            'Não foi possível carregar as atividades da turma. Tente novamente.'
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
      const dados = await apiRequest<AtividadeItem[]>(
        `/api/v1/turmas/${turmaId}/atividades`
      );
      setAtividades(dados);
    } catch (error) {
      setErro(
        obterMensagemErro(
          error,
          'Não foi possível atualizar a lista de atividades. Tente novamente.'
        )
      );
    } finally {
      setCarregando(false);
    }
  }

  function abrirModalNova() {
    setAtividadeEditando(null);
    setTitulo('');
    setDescricao('');
    setDataLimiteInput('');
    setPermiteAtraso(true);
    setStatusForm('publicada');
    setErrosForm({});
    setErroModal(null);
    setModalFormAberto(true);
  }

  function abrirModalEditar(atividade: AtividadeItem) {
    setAtividadeEditando(atividade);
    setTitulo(atividade.titulo);
    setDescricao(atividade.descricao);
    setDataLimiteInput(isoParaDatetimeLocal(atividade.dataLimite));
    setPermiteAtraso(atividade.permiteAtraso);
    setStatusForm(atividade.status);
    setErrosForm({});
    setErroModal(null);
    setModalFormAberto(true);
  }

  function fecharModalForm() {
    if (salvando) return;
    setModalFormAberto(false);
  }

  async function handleSalvarAtividade(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErroModal(null);

    const dataLimiteIso = datetimeLocalParaIso(dataLimiteInput);
    if (dataLimiteInput.trim() && !dataLimiteIso) {
      setErrosForm({ dataLimite: 'Informe uma data limite válida.' });
      return;
    }

    if (atividadeEditando) {
      const parsed = atualizarAtividadeSchema.safeParse({
        atividadeId: atividadeEditando.id,
        titulo,
        descricao,
        dataLimite: dataLimiteIso,
        permiteAtraso,
        status: statusForm,
      });

      if (!parsed.success) {
        const novosErros: ErrosAtividadeForm = {};
        for (const issue of parsed.error.issues) {
          const campo = issue.path[0];
          if (campo === 'titulo' && !novosErros.titulo) novosErros.titulo = issue.message;
          else if (campo === 'descricao' && !novosErros.descricao) {
            novosErros.descricao = issue.message;
          } else if (campo === 'dataLimite' && !novosErros.dataLimite) {
            novosErros.dataLimite = issue.message;
          }
        }
        setErrosForm(novosErros);
        return;
      }

      setErrosForm({});
      setSalvando(true);

      try {
        const atualizada = await apiRequest<AtividadeItem>(
          `/api/v1/atividades/${atividadeEditando.id}`,
          {
            method: 'PATCH',
            body: {
              titulo: parsed.data.titulo,
              descricao: parsed.data.descricao,
              dataLimite: dataLimiteIso,
              permiteAtraso: parsed.data.permiteAtraso,
              status: parsed.data.status,
            },
          }
        );

        setAtividades((anteriores) =>
          anteriores.map((item) => (item.id === atualizada.id ? atualizada : item))
        );
        setModalFormAberto(false);
        setFeedbackSucesso(`Atividade "${atualizada.titulo}" atualizada com sucesso.`);
      } catch (error) {
        setErroModal(
          obterMensagemErro(
            error,
            'Não foi possível salvar as alterações da atividade. Tente novamente.'
          )
        );
      } finally {
        setSalvando(false);
      }

      return;
    }

    const parsed = criarAtividadeSchema.safeParse({
      turmaId,
      titulo,
      descricao,
      dataLimite: dataLimiteIso,
      permiteAtraso,
      status: statusForm,
    });

    if (!parsed.success) {
      const novosErros: ErrosAtividadeForm = {};
      for (const issue of parsed.error.issues) {
        const campo = issue.path[0];
        if (campo === 'titulo' && !novosErros.titulo) novosErros.titulo = issue.message;
        else if (campo === 'descricao' && !novosErros.descricao) {
          novosErros.descricao = issue.message;
        } else if (campo === 'dataLimite' && !novosErros.dataLimite) {
          novosErros.dataLimite = issue.message;
        }
      }
      setErrosForm(novosErros);
      return;
    }

    setErrosForm({});
    setSalvando(true);

    try {
      const criada = await apiRequest<AtividadeItem>(
        `/api/v1/turmas/${turmaId}/atividades`,
        {
          method: 'POST',
          body: {
            titulo: parsed.data.titulo,
            descricao: parsed.data.descricao,
            dataLimite: dataLimiteIso,
            permiteAtraso: parsed.data.permiteAtraso,
            status: parsed.data.status,
          },
        }
      );

      setAtividades((anteriores) => [criada, ...anteriores]);
      setModalFormAberto(false);
      setFeedbackSucesso(`Atividade "${criada.titulo}" criada com sucesso.`);
    } catch (error) {
      setErroModal(
        obterMensagemErro(error, 'Não foi possível criar a atividade. Tente novamente.')
      );
    } finally {
      setSalvando(false);
    }
  }

  async function handleAlterarStatusRapido(
    atividade: AtividadeItem,
    novoStatus: AtividadeStatus
  ) {
    setAtualizandoStatusId(atividade.id);
    setErro(null);

    try {
      const atualizada = await apiRequest<AtividadeItem>(
        `/api/v1/atividades/${atividade.id}`,
        {
          method: 'PATCH',
          body: { status: novoStatus },
        }
      );

      setAtividades((anteriores) =>
        anteriores.map((item) => (item.id === atualizada.id ? atualizada : item))
      );
      setFeedbackSucesso(
        novoStatus === 'publicada'
          ? `Atividade "${atualizada.titulo}" publicada.`
          : `Atividade "${atualizada.titulo}" encerrada.`
      );
    } catch (error) {
      setErro(
        obterMensagemErro(
          error,
          'Não foi possível alterar o status da atividade. Tente novamente.'
        )
      );
    } finally {
      setAtualizandoStatusId(null);
    }
  }

  async function handleConfirmarArquivar() {
    if (!atividadeParaArquivar) return;

    setArquivando(true);
    setErroArquivar(null);

    try {
      await apiRequest<AtividadeItem>(
        `/api/v1/atividades/${atividadeParaArquivar.id}`,
        {
          method: 'DELETE',
        }
      );

      const tituloArquivada = atividadeParaArquivar.titulo;
      setAtividades((anteriores) =>
        anteriores.filter((item) => item.id !== atividadeParaArquivar.id)
      );
      setAtividadeParaArquivar(null);
      setFeedbackSucesso(`Atividade "${tituloArquivada}" arquivada com sucesso.`);
    } catch (error) {
      setErroArquivar(
        obterMensagemErro(
          error,
          'Não foi possível arquivar a atividade. Tente novamente.'
        )
      );
    } finally {
      setArquivando(false);
    }
  }

  return (
    <section aria-label="Atividades da turma" className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-zinc-900">Atividades</h2>
          <p className="text-sm text-zinc-500">
            {carregando
              ? 'Carregando atividades...'
              : `${atividades.length} ${atividades.length === 1 ? 'atividade ativa' : 'atividades ativas'}`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={recarregar}
            loading={carregando}
          >
            Atualizar
          </Button>
          <Button type="button" size="sm" onClick={abrirModalNova}>
            Nova atividade
          </Button>
        </div>
      </div>

      {feedbackSucesso && <Alert variant="success">{feedbackSucesso}</Alert>}
      {erro && <Alert variant="error">{erro}</Alert>}

      {carregando && atividades.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-zinc-500">
            Carregando atividades da turma...
          </CardContent>
        </Card>
      ) : atividades.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <p className="text-sm font-medium text-zinc-900">
              Nenhuma atividade cadastrada nesta turma.
            </p>
            <p className="max-w-sm text-sm text-zinc-500">
              Publique uma atividade com instruções e prazo para receber as entregas dos
              alunos.
            </p>
            <Button type="button" size="sm" onClick={abrirModalNova}>
              Nova atividade
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {atividades.map((atividade) => {
            const badge = STATUS_BADGE[atividade.status];
            const alterandoStatus = atualizandoStatusId === atividade.id;

            return (
              <Card key={atividade.id}>
                <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-zinc-900">
                        {atividade.titulo}
                      </h3>
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                    </div>

                    <p className="line-clamp-2 whitespace-pre-line text-sm text-zinc-600">
                      {atividade.descricao}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-zinc-500">
                      <span>Prazo: {formatarDataHora(atividade.dataLimite)}</span>
                      <span>
                        {atividade.permiteAtraso
                          ? 'Aceita entregas após o prazo'
                          : 'Bloqueia entregas após o prazo'}
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Link
                      href={`/professor/atividades/${atividade.id}`}
                      className="inline-flex h-9 items-center justify-center rounded-lg border border-zinc-900 bg-zinc-900 px-3 text-sm font-medium text-white transition-colors hover:bg-zinc-800"
                    >
                      Submissões
                    </Link>

                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => abrirModalEditar(atividade)}
                    >
                      Editar
                    </Button>

                    {atividade.status === 'rascunho' && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        loading={alterandoStatus}
                        onClick={() => handleAlterarStatusRapido(atividade, 'publicada')}
                      >
                        Publicar
                      </Button>
                    )}

                    {atividade.status === 'publicada' && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        loading={alterandoStatus}
                        onClick={() => handleAlterarStatusRapido(atividade, 'encerrada')}
                      >
                        Encerrar
                      </Button>
                    )}

                    {atividade.status === 'encerrada' && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        loading={alterandoStatus}
                        onClick={() => handleAlterarStatusRapido(atividade, 'publicada')}
                      >
                        Reabrir
                      </Button>
                    )}

                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-red-700 hover:bg-red-50 hover:text-red-800"
                      onClick={() => {
                        setErroArquivar(null);
                        setAtividadeParaArquivar(atividade);
                      }}
                    >
                      Arquivar
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Modal: Criar / Editar atividade */}
      <Modal
        open={modalFormAberto}
        onClose={fecharModalForm}
        closeable={!salvando}
        title={atividadeEditando ? 'Editar atividade' : 'Nova atividade'}
        description={
          atividadeEditando
            ? 'Atualize as orientações, o prazo ou o status desta atividade.'
            : 'Defina as instruções e o prazo da atividade para esta turma.'
        }
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={fecharModalForm}
              disabled={salvando}
            >
              Cancelar
            </Button>
            <Button type="submit" form={FORM_ATIVIDADE_ID} loading={salvando}>
              {salvando
                ? 'Salvando...'
                : atividadeEditando
                  ? 'Salvar alterações'
                  : 'Criar atividade'}
            </Button>
          </>
        }
      >
        <form
          id={FORM_ATIVIDADE_ID}
          onSubmit={handleSalvarAtividade}
          noValidate
          className="space-y-4"
        >
          {erroModal && <Alert variant="error">{erroModal}</Alert>}

          <Input
            label="Título"
            name="titulo"
            autoFocus
            placeholder="Ex.: Relatório da Semana 3"
            value={titulo}
            onChange={(event) => {
              setTitulo(event.target.value);
              if (errosForm.titulo) setErrosForm((prev) => ({ ...prev, titulo: undefined }));
            }}
            error={errosForm.titulo}
            disabled={salvando}
          />

          <Textarea
            label="Descrição e orientações"
            name="descricao"
            rows={4}
            placeholder="Descreva o que os alunos devem entregar e eventuais critérios de avaliação."
            value={descricao}
            onChange={(event) => {
              setDescricao(event.target.value);
              if (errosForm.descricao) {
                setErrosForm((prev) => ({ ...prev, descricao: undefined }));
              }
            }}
            error={errosForm.descricao}
            disabled={salvando}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Prazo de entrega (opcional)"
              name="dataLimite"
              type="datetime-local"
              value={dataLimiteInput}
              onChange={(event) => {
                setDataLimiteInput(event.target.value);
                if (errosForm.dataLimite) {
                  setErrosForm((prev) => ({ ...prev, dataLimite: undefined }));
                }
              }}
              error={errosForm.dataLimite}
              disabled={salvando}
            />

            <Select
              label="Status"
              value={statusForm}
              onChange={(event) => setStatusForm(event.target.value as AtividadeStatus)}
              disabled={salvando}
            >
              <option value="publicada">Publicada (visível aos alunos)</option>
              <option value="rascunho">Rascunho (oculta aos alunos)</option>
              <option value="encerrada">Encerrada (bloqueia novos envios)</option>
            </Select>
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-700">
            <input
              type="checkbox"
              checked={permiteAtraso}
              onChange={(event) => setPermiteAtraso(event.target.checked)}
              disabled={salvando}
              className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900"
            />
            <span>
              <span className="block font-medium text-zinc-900">
                Permitir entregas após o prazo
              </span>
              <span className="block text-xs text-zinc-500">
                Quando desmarcado, alunos não poderão enviar após a data limite.
              </span>
            </span>
          </label>
        </form>
      </Modal>

      {/* Modal: Confirmar arquivamento */}
      <Modal
        open={atividadeParaArquivar !== null}
        onClose={() => {
          if (!arquivando) setAtividadeParaArquivar(null);
        }}
        closeable={!arquivando}
        title="Arquivar atividade"
        description={atividadeParaArquivar?.titulo}
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setAtividadeParaArquivar(null)}
              disabled={arquivando}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={handleConfirmarArquivar}
              loading={arquivando}
            >
              {arquivando ? 'Arquivando...' : 'Arquivar atividade'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {erroArquivar && <Alert variant="error">{erroArquivar}</Alert>}
          <Alert variant="warning">
            Ao arquivar, esta atividade será encerrada e removida da listagem ativa da
            turma. Esta ação não pode ser desfeita pela interface.
          </Alert>
        </div>
      </Modal>
    </section>
  );
}
