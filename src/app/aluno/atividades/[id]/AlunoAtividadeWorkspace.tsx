'use client';

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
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
  Modal,
  Textarea,
} from '@/src/components/ui';
import { ApiClientError, apiRequest } from '@/src/lib/api-client';
import {
  ACCEPT_ANEXOS_ATRIBUTO,
  DESCRICAO_ARQUIVOS_PERMITIDOS,
  uploadAnexoSubmissao,
  validarArquivoParaUpload,
  type EtapaUploadAnexo,
} from '@/src/lib/upload-anexo';
import { salvarSubmissaoSchema } from '@/src/modules/submissoes/schema';

export type SubmissaoStatus = 'enviada' | 'recebida' | 'ajustes_solicitados' | 'aprovada';

export interface AtividadeAlunoResumo {
  id: string;
  turmaId: string;
  turmaNome: string;
  titulo: string;
  descricao: string;
  dataLimite: string | null;
  permiteAtraso: boolean;
  status: 'publicada' | 'encerrada';
  prazoEncerrado: boolean;
}

interface AnexoItem {
  id: string;
  nomeOriginal: string;
  mimeType: string;
  tamanhoBytes: number;
  createdAt?: string;
}

interface SubmissaoAluno {
  id: string;
  atividadeId: string;
  alunoId: string;
  textoResposta: string;
  status: SubmissaoStatus;
  feedbackProfessor: string | null;
  recebidoEm: string | null;
  enviadoEm: string;
  updatedAt: string;
  anexos: AnexoItem[];
}

interface SalvarSubmissaoResposta {
  id: string;
  atividadeId: string;
  alunoId: string;
  textoResposta: string;
  status: SubmissaoStatus;
  feedbackProfessor: string | null;
  recebidoEm: string | null;
  enviadoEm: string;
  updatedAt: string;
}

interface DownloadAnexoResponse {
  anexoId: string;
  nomeOriginal: string;
  mimeType: string;
  tamanhoBytes: number;
  downloadUrl: string;
}

interface AlunoAtividadeWorkspaceProps {
  atividade: AtividadeAlunoResumo;
}

const SUBMISSAO_BADGE: Record<
  SubmissaoStatus,
  { label: string; variant: 'neutral' | 'success' | 'warning' }
> = {
  enviada: { label: 'Enviada', variant: 'neutral' },
  recebida: { label: 'Recebida', variant: 'neutral' },
  ajustes_solicitados: { label: 'Ajustes solicitados', variant: 'warning' },
  aprovada: { label: 'Aprovada', variant: 'success' },
};

const MENSAGEM_ETAPA_UPLOAD: Record<EtapaUploadAnexo, string> = {
  preparando: 'Preparando envio...',
  enviando: 'Enviando arquivo...',
  confirmando: 'Confirmando anexo...',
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

function obterMotivoBloqueio(
  atividade: AtividadeAlunoResumo,
  submissao: SubmissaoAluno | null
): string | null {
  if (atividade.status !== 'publicada') {
    return 'Esta atividade foi encerrada pelo professor e não aceita mais envios ou alterações.';
  }

  if (submissao?.status === 'aprovada') {
    return 'Sua entrega já foi aprovada pelo professor e não pode mais ser alterada.';
  }

  if (submissao?.status === 'recebida') {
    return 'Sua entrega já foi marcada como recebida pelo professor. Edições só são liberadas se ajustes forem solicitados.';
  }

  if (
    !atividade.permiteAtraso &&
    atividade.prazoEncerrado &&
    submissao?.status !== 'ajustes_solicitados'
  ) {
    return 'O prazo desta atividade foi encerrado e não são permitidos envios em atraso.';
  }

  return null;
}

export function AlunoAtividadeWorkspace({ atividade }: AlunoAtividadeWorkspaceProps) {
  const [submissao, setSubmissao] = useState<SubmissaoAluno | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erroCarregamento, setErroCarregamento] = useState<string | null>(null);

  // Formulário de resposta
  const [textoResposta, setTextoResposta] = useState('');
  const [erroTexto, setErroTexto] = useState<string | undefined>(undefined);
  const [erroEnvio, setErroEnvio] = useState<string | null>(null);
  const [sucessoEnvio, setSucessoEnvio] = useState<string | null>(null);
  const [salvandoResposta, setSalvandoResposta] = useState(false);

  // Upload, download e remoção de anexos
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [etapaUpload, setEtapaUpload] = useState<EtapaUploadAnexo | null>(null);
  const [erroAnexo, setErroAnexo] = useState<string | null>(null);
  const [sucessoAnexo, setSucessoAnexo] = useState<string | null>(null);
  const [baixandoAnexoId, setBaixandoAnexoId] = useState<string | null>(null);
  const [anexoParaRemover, setAnexoParaRemover] = useState<AnexoItem | null>(null);
  const [removendoAnexo, setRemovendoAnexo] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    async function carregarMinhaSubmissao() {
      try {
        const dados = await apiRequest<SubmissaoAluno | null>(
          `/api/v1/atividades/${atividade.id}/minha-submissao`,
          { signal: controller.signal }
        );
        setSubmissao(dados);
        setTextoResposta(dados?.textoResposta ?? '');
        setErroCarregamento(null);
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setErroCarregamento(
          obterMensagemErro(
            error,
            'Não foi possível carregar os dados da sua entrega. Tente novamente.'
          )
        );
      } finally {
        if (!controller.signal.aborted) {
          setCarregando(false);
        }
      }
    }

    void carregarMinhaSubmissao();

    return () => {
      controller.abort();
    };
  }, [atividade.id]);

  const motivoBloqueio = obterMotivoBloqueio(atividade, submissao);
  const editavel = !carregando && motivoBloqueio === null;

  async function handleSalvarResposta(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editavel) return;

    setErroEnvio(null);
    setSucessoEnvio(null);

    const parsed = salvarSubmissaoSchema.safeParse({
      atividadeId: atividade.id,
      textoResposta,
    });

    if (!parsed.success) {
      setErroTexto(
        parsed.error.issues[0]?.message ?? 'Escreva uma resposta para registrar sua entrega.'
      );
      return;
    }

    setErroTexto(undefined);
    setSalvandoResposta(true);

    try {
      const resposta = await apiRequest<SalvarSubmissaoResposta>(
        `/api/v1/atividades/${atividade.id}/submissoes`,
        {
          method: 'PUT',
          body: { textoResposta: parsed.data.textoResposta },
        }
      );

      const eraPrimeiraEntrega = submissao === null;
      const eraAjuste = submissao?.status === 'ajustes_solicitados';

      setSubmissao((anterior) => ({
        ...resposta,
        anexos: anterior?.anexos ?? [],
      }));
      setTextoResposta(resposta.textoResposta);
      setSucessoEnvio(
        eraPrimeiraEntrega
          ? 'Entrega enviada com sucesso. Agora você também pode anexar arquivos abaixo, se necessário.'
          : eraAjuste
            ? 'Entrega reenviada com os ajustes solicitados.'
            : 'Alterações na entrega salvas com sucesso.'
      );
    } catch (error) {
      setErroEnvio(
        obterMensagemErro(
          error,
          'Não foi possível salvar sua entrega. Verifique sua conexão e tente novamente.'
        )
      );
    } finally {
      setSalvandoResposta(false);
    }
  }

  async function handleSelecionarArquivo(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !submissao || !editavel) return;

    setErroAnexo(null);
    setSucessoAnexo(null);

    const erroValidacao = validarArquivoParaUpload(file);
    if (erroValidacao) {
      setErroAnexo(erroValidacao);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    try {
      const novoAnexo = await uploadAnexoSubmissao({
        submissaoId: submissao.id,
        file,
        onEtapa: (etapa) => setEtapaUpload(etapa),
      });

      setSubmissao((anterior) =>
        anterior
          ? {
              ...anterior,
              anexos: [
                ...anterior.anexos,
                {
                  id: novoAnexo.id,
                  nomeOriginal: novoAnexo.nomeOriginal,
                  mimeType: novoAnexo.mimeType,
                  tamanhoBytes: novoAnexo.tamanhoBytes,
                  createdAt: novoAnexo.createdAt,
                },
              ],
            }
          : anterior
      );
      setSucessoAnexo(`Arquivo "${novoAnexo.nomeOriginal}" anexado com sucesso.`);
    } catch (error) {
      setErroAnexo(
        obterMensagemErro(
          error,
          'Não foi possível enviar o arquivo. Tente novamente.'
        )
      );
    } finally {
      setEtapaUpload(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleBaixarAnexo(anexoId: string) {
    setBaixandoAnexoId(anexoId);
    setErroAnexo(null);

    try {
      const resultado = await apiRequest<DownloadAnexoResponse>(
        `/api/v1/anexos/${anexoId}/download`
      );
      window.open(resultado.downloadUrl, '_blank', 'noopener,noreferrer');
    } catch (error) {
      setErroAnexo(
        obterMensagemErro(
          error,
          'Não foi possível gerar o link para baixar este arquivo. Tente novamente.'
        )
      );
    } finally {
      setBaixandoAnexoId(null);
    }
  }

  async function handleConfirmarRemoverAnexo() {
    if (!anexoParaRemover) return;

    setRemovendoAnexo(true);
    setErroAnexo(null);
    setSucessoAnexo(null);

    try {
      await apiRequest(`/api/v1/anexos/${anexoParaRemover.id}`, {
        method: 'DELETE',
      });

      const removido = anexoParaRemover;
      setSubmissao((anterior) =>
        anterior
          ? {
              ...anterior,
              anexos: anterior.anexos.filter((item) => item.id !== removido.id),
            }
          : anterior
      );
      setAnexoParaRemover(null);
      setSucessoAnexo(`Anexo "${removido.nomeOriginal}" removido.`);
    } catch (error) {
      setErroAnexo(
        obterMensagemErro(
          error,
          'Não foi possível remover este anexo. Tente novamente.'
        )
      );
    } finally {
      setRemovendoAnexo(false);
    }
  }

  const badgeSubmissao = submissao
    ? SUBMISSAO_BADGE[submissao.status]
    : { label: 'Não enviada', variant: 'neutral' as const };

  const labelBotaoEnviar = salvandoResposta
    ? 'Salvando...'
    : !submissao
      ? 'Enviar entrega'
      : submissao.status === 'ajustes_solicitados'
        ? 'Reenviar com ajustes'
        : 'Salvar alterações';

  return (
    <div className="space-y-6">
      <nav
        aria-label="Caminho de navegação"
        className="flex flex-wrap items-center gap-2 text-sm"
      >
        <Link
          href="/aluno"
          className="text-zinc-500 transition-colors hover:text-zinc-900"
        >
          Feed
        </Link>
        <span aria-hidden="true" className="text-zinc-400">
          /
        </span>
        <Link
          href={`/aluno/turmas/${atividade.turmaId}`}
          className="text-zinc-500 transition-colors hover:text-zinc-900"
        >
          {atividade.turmaNome}
        </Link>
        <span aria-hidden="true" className="text-zinc-400">
          /
        </span>
        <span className="font-medium text-zinc-900">{atividade.titulo}</span>
      </nav>

      {/* Cabeçalho da atividade */}
      <Card>
        <CardHeader className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-1">
              <CardTitle as="h2" className="text-base">
                {atividade.titulo}
              </CardTitle>
              <CardDescription>
                Prazo: {formatarDataHora(atividade.dataLimite)} ·{' '}
                {atividade.permiteAtraso
                  ? 'Aceita entregas após o prazo'
                  : 'Não aceita entregas após o prazo'}
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={atividade.status === 'publicada' ? 'success' : 'neutral'}>
                {atividade.status === 'publicada' ? 'Publicada' : 'Encerrada'}
              </Badge>
              {!carregando && (
                <Badge variant={badgeSubmissao.variant}>{badgeSubmissao.label}</Badge>
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent>
          <p className="whitespace-pre-line text-sm leading-relaxed text-zinc-700">
            {atividade.descricao}
          </p>
        </CardContent>
      </Card>

      {erroCarregamento && <Alert variant="error">{erroCarregamento}</Alert>}

      {/* Destaque do parecer do professor */}
      {submissao?.feedbackProfessor && (
        <Alert
          variant={
            submissao.status === 'ajustes_solicitados'
              ? 'warning'
              : submissao.status === 'aprovada'
                ? 'success'
                : 'info'
          }
          title={
            submissao.status === 'ajustes_solicitados'
              ? 'Ajustes solicitados pelo professor'
              : 'Parecer do professor'
          }
        >
          <p className="whitespace-pre-line">{submissao.feedbackProfessor}</p>
        </Alert>
      )}

      {/* Aviso de bloqueio quando não editável */}
      {!carregando && motivoBloqueio && <Alert variant="info">{motivoBloqueio}</Alert>}

      {/* Formulário de resposta */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle as="h2" className="text-base">
              Minha entrega
            </CardTitle>
            {submissao && (
              <span className="text-xs text-zinc-500">
                Última atualização: {formatarDataHora(submissao.updatedAt)}
              </span>
            )}
          </div>
          <CardDescription>
            Escreva sua resposta ou um resumo do material entregue.
          </CardDescription>
        </CardHeader>

        <CardContent>
          {carregando ? (
            <p className="py-6 text-center text-sm text-zinc-500">
              Carregando sua entrega...
            </p>
          ) : (
            <form onSubmit={handleSalvarResposta} noValidate className="space-y-4">
              {sucessoEnvio && <Alert variant="success">{sucessoEnvio}</Alert>}
              {erroEnvio && <Alert variant="error">{erroEnvio}</Alert>}

              <Textarea
                label="Resposta"
                name="textoResposta"
                rows={6}
                placeholder="Digite aqui sua resposta ou observações sobre a entrega..."
                value={textoResposta}
                onChange={(event) => {
                  setTextoResposta(event.target.value);
                  if (erroTexto) setErroTexto(undefined);
                }}
                error={erroTexto}
                disabled={!editavel || salvandoResposta}
              />

              {editavel && (
                <div className="flex justify-end">
                  <Button type="submit" loading={salvandoResposta}>
                    {labelBotaoEnviar}
                  </Button>
                </div>
              )}
            </form>
          )}
        </CardContent>
      </Card>

      {/* Seção de anexos */}
      <Card>
        <CardHeader>
          <CardTitle as="h2" className="text-base">
            Anexos
          </CardTitle>
          <CardDescription>{DESCRICAO_ARQUIVOS_PERMITIDOS}</CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {sucessoAnexo && <Alert variant="success">{sucessoAnexo}</Alert>}
          {erroAnexo && <Alert variant="error">{erroAnexo}</Alert>}

          {carregando ? (
            <p className="py-4 text-center text-sm text-zinc-500">Carregando anexos...</p>
          ) : !submissao ? (
            <Alert variant="info">
              Envie primeiro sua resposta em texto acima para liberar o envio de anexos.
            </Alert>
          ) : (
            <>
              {editavel && (
                <div className="space-y-2 rounded-lg border border-dashed border-zinc-300 bg-zinc-50 p-4">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-0.5">
                      <p className="text-sm font-medium text-zinc-800">
                        Adicionar arquivo à entrega
                      </p>
                      <p className="text-xs text-zinc-500">
                        {etapaUpload
                          ? MENSAGEM_ETAPA_UPLOAD[etapaUpload]
                          : 'Os arquivos ficam armazenados de forma privada para você e seu professor.'}
                      </p>
                    </div>

                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      loading={etapaUpload !== null}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      {etapaUpload ? MENSAGEM_ETAPA_UPLOAD[etapaUpload] : 'Escolher arquivo'}
                    </Button>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={ACCEPT_ANEXOS_ATRIBUTO}
                    onChange={handleSelecionarArquivo}
                    disabled={!editavel || etapaUpload !== null}
                    className="sr-only"
                    aria-label="Selecionar arquivo para anexar"
                  />
                </div>
              )}

              {submissao.anexos.length === 0 ? (
                <p className="py-2 text-sm text-zinc-500">
                  Nenhum arquivo anexado a esta entrega.
                </p>
              ) : (
                <ul className="divide-y divide-zinc-100 rounded-lg border border-zinc-200">
                  {submissao.anexos.map((anexo) => (
                    <li
                      key={anexo.id}
                      className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-zinc-900">
                          {anexo.nomeOriginal}
                        </p>
                        <p className="text-xs text-zinc-500">
                          {formatarTamanhoArquivo(anexo.tamanhoBytes)}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          loading={baixandoAnexoId === anexo.id}
                          onClick={() => handleBaixarAnexo(anexo.id)}
                        >
                          {baixandoAnexoId === anexo.id ? 'Gerando link...' : 'Baixar'}
                        </Button>

                        {editavel && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="text-red-700 hover:bg-red-50 hover:text-red-800"
                            onClick={() => setAnexoParaRemover(anexo)}
                          >
                            Remover
                          </Button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Modal: Confirmar remoção de anexo */}
      <Modal
        open={anexoParaRemover !== null}
        onClose={() => {
          if (!removendoAnexo) setAnexoParaRemover(null);
        }}
        closeable={!removendoAnexo}
        title="Remover anexo"
        description={anexoParaRemover?.nomeOriginal}
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setAnexoParaRemover(null)}
              disabled={removendoAnexo}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={handleConfirmarRemoverAnexo}
              loading={removendoAnexo}
            >
              {removendoAnexo ? 'Removendo...' : 'Remover anexo'}
            </Button>
          </>
        }
      >
        <p className="text-sm text-zinc-600">
          O arquivo será removido permanentemente da sua entrega. Você poderá enviar outro
          arquivo enquanto a entrega estiver liberada para edição.
        </p>
      </Modal>
    </div>
  );
}
