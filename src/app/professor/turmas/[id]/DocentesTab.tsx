'use client';

import { useEffect, useState, type FormEvent } from 'react';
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
  Select,
} from '@/src/components/ui';
import { ApiClientError, apiRequest } from '@/src/lib/api-client';
import { vincularDocenteSchema } from '@/src/modules/turmas/schema';

interface ProfessorOpcao {
  id: string;
  nome: string;
  email: string | null;
  ativo: boolean;
}

interface VinculoDocenteResposta {
  id: string;
  turmaId: string;
  professorId: string;
  vinculo: 'substituto' | 'auxiliar';
  validoAte: string | null;
  ativo: boolean;
}

interface VinculoRegistradoSessao {
  id: string;
  professorLabel: string;
  vinculo: 'substituto' | 'auxiliar';
  validoAte: string | null;
}

interface DocentesTabProps {
  turmaId: string;
  professorResponsavelId: string;
  actorId: string;
  actorRole: SessionActor['role'];
}

const formatadorDataHora = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

function formatarValidade(valor: string | null): string {
  if (!valor) return 'Sem data de expiração';
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return '—';
  return `Válido até ${formatadorDataHora.format(data)}`;
}

function obterMensagemErro(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) {
    return error.message;
  }
  return fallback;
}

export function DocentesTab({
  turmaId,
  professorResponsavelId,
  actorId,
  actorRole,
}: DocentesTabProps) {
  const podeGerenciarSubstitutos = actorRole === 'admin';

  const [professores, setProfessores] = useState<ProfessorOpcao[]>([]);
  const [carregandoProfessores, setCarregandoProfessores] = useState(podeGerenciarSubstitutos);
  const [usarFallbackId, setUsarFallbackId] = useState(false);

  const [professorId, setProfessorId] = useState('');
  const [vinculo, setVinculo] = useState<'substituto' | 'auxiliar'>('substituto');
  const [validoAteInput, setValidoAteInput] = useState('');
  const [erroProfessor, setErroProfessor] = useState<string | undefined>(undefined);
  const [erroValidoAte, setErroValidoAte] = useState<string | undefined>(undefined);
  const [erroEnvio, setErroEnvio] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);
  const [vinculando, setVinculando] = useState(false);
  const [vinculosSessao, setVinculosSessao] = useState<VinculoRegistradoSessao[]>([]);

  useEffect(() => {
    if (!podeGerenciarSubstitutos) return;

    const controller = new AbortController();

    async function carregarProfessores() {
      try {
        const lista = await apiRequest<ProfessorOpcao[]>('/api/v1/usuarios/professores', {
          signal: controller.signal,
        });
        setProfessores(lista);
        setUsarFallbackId(false);
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setUsarFallbackId(true);
      } finally {
        if (!controller.signal.aborted) {
          setCarregandoProfessores(false);
        }
      }
    }

    void carregarProfessores();

    return () => {
      controller.abort();
    };
  }, [podeGerenciarSubstitutos]);

  const professorTitular = professores.find((item) => item.id === professorResponsavelId);
  const opcoesSubstitutos = professores.filter(
    (item) => item.ativo && item.id !== professorResponsavelId
  );

  async function handleVincular(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErroEnvio(null);
    setSucesso(null);

    let validoAteIso: string | null = null;
    if (validoAteInput.trim()) {
      const data = new Date(validoAteInput);
      if (Number.isNaN(data.getTime())) {
        setErroValidoAte('Informe uma data de validade válida.');
        return;
      }
      validoAteIso = data.toISOString();
    }

    const parsed = vincularDocenteSchema.safeParse({
      turmaId,
      professorId: professorId.trim(),
      vinculo,
      validoAte: validoAteIso,
    });

    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        if (issue.path[0] === 'professorId') {
          setErroProfessor(issue.message);
        } else if (issue.path[0] === 'validoAte') {
          setErroValidoAte(issue.message);
        } else {
          setErroEnvio(issue.message);
        }
      }
      return;
    }

    setErroProfessor(undefined);
    setErroValidoAte(undefined);
    setVinculando(true);

    try {
      const registro = await apiRequest<VinculoDocenteResposta>(
        `/api/v1/turmas/${turmaId}/docentes`,
        {
          method: 'POST',
          body: {
            professorId: parsed.data.professorId,
            vinculo: parsed.data.vinculo,
            validoAte: validoAteIso,
          },
        }
      );

      const encontrado = professores.find((item) => item.id === registro.professorId);
      const label = encontrado
        ? `${encontrado.nome}${encontrado.email ? ` (${encontrado.email})` : ''}`
        : registro.professorId;

      setVinculosSessao((anteriores) => [
        {
          id: registro.id,
          professorLabel: label,
          vinculo: registro.vinculo,
          validoAte: registro.validoAte,
        },
        ...anteriores.filter((item) => item.id !== registro.id),
      ]);

      setProfessorId('');
      setValidoAteInput('');
      setSucesso('Vínculo docente registrado com sucesso.');
    } catch (error) {
      setErroEnvio(
        obterMensagemErro(
          error,
          'Não foi possível vincular o docente à turma. Tente novamente.'
        )
      );
    } finally {
      setVinculando(false);
    }
  }

  return (
    <section aria-label="Docentes da turma" className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle as="h2" className="text-base">
              Professor responsável (titular)
            </CardTitle>
            <Badge variant="success">Titular</Badge>
          </div>
          <CardDescription>
            Responsável principal pelas atividades, alunos e entregas desta turma.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {actorId === professorResponsavelId ? (
            <p className="text-sm text-zinc-700">
              Você é o professor titular desta turma.
            </p>
          ) : professorTitular ? (
            <div className="space-y-0.5 text-sm">
              <p className="font-medium text-zinc-900">{professorTitular.nome}</p>
              {professorTitular.email && (
                <p className="text-zinc-500">{professorTitular.email}</p>
              )}
            </div>
          ) : (
            <p className="text-sm text-zinc-600">
              Identificador do responsável:{' '}
              <span className="font-mono text-xs text-zinc-800">
                {professorResponsavelId}
              </span>
            </p>
          )}
        </CardContent>
      </Card>

      {!podeGerenciarSubstitutos ? (
        <Alert variant="info" title="Professores substitutos e auxiliares">
          A vinculação de professores substitutos ou auxiliares é realizada exclusivamente
          pela coordenação (perfil Administrador). Caso precise delegar o acompanhamento
          desta turma, solicite à coordenação.
        </Alert>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle as="h2" className="text-base">
              Vincular professor substituto ou auxiliar
            </CardTitle>
            <CardDescription>
              Conceda acesso temporário ou contínuo a outro docente para acompanhar esta
              turma.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            <Alert variant="info">
              Se o docente selecionado já tiver vínculo nesta turma, o tipo e a validade
              serão atualizados automaticamente.
            </Alert>

            {sucesso && <Alert variant="success">{sucesso}</Alert>}
            {erroEnvio && <Alert variant="error">{erroEnvio}</Alert>}

            <form onSubmit={handleVincular} noValidate className="space-y-4">
              {usarFallbackId ? (
                <Input
                  label="ID do professor (UUID)"
                  name="professorId"
                  placeholder="00000000-0000-0000-0000-000000000000"
                  hint="Não foi possível carregar a lista de professores. Informe o UUID do docente."
                  value={professorId}
                  onChange={(event) => {
                    setProfessorId(event.target.value);
                    if (erroProfessor) setErroProfessor(undefined);
                  }}
                  error={erroProfessor}
                  disabled={vinculando}
                />
              ) : (
                <Select
                  label="Professor"
                  value={professorId}
                  onChange={(event) => {
                    setProfessorId(event.target.value);
                    if (erroProfessor) setErroProfessor(undefined);
                  }}
                  error={erroProfessor}
                  hint={
                    carregandoProfessores
                      ? 'Carregando professores ativos...'
                      : opcoesSubstitutos.length === 0
                        ? 'Nenhum outro professor ativo disponível para vinculação.'
                        : undefined
                  }
                  disabled={vinculando || carregandoProfessores}
                >
                  <option value="">Selecione um professor...</option>
                  {opcoesSubstitutos.map((professor) => (
                    <option key={professor.id} value={professor.id}>
                      {professor.nome}
                      {professor.email ? ` (${professor.email})` : ''}
                    </option>
                  ))}
                </Select>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <Select
                  label="Tipo de vínculo"
                  value={vinculo}
                  onChange={(event) =>
                    setVinculo(event.target.value as 'substituto' | 'auxiliar')
                  }
                  disabled={vinculando}
                >
                  <option value="substituto">Substituto</option>
                  <option value="auxiliar">Auxiliar</option>
                </Select>

                <Input
                  label="Válido até (opcional)"
                  name="validoAte"
                  type="datetime-local"
                  hint="Deixe em branco para vínculo sem data de expiração."
                  value={validoAteInput}
                  onChange={(event) => {
                    setValidoAteInput(event.target.value);
                    if (erroValidoAte) setErroValidoAte(undefined);
                  }}
                  error={erroValidoAte}
                  disabled={vinculando}
                />
              </div>

              <div className="flex justify-end">
                <Button type="submit" loading={vinculando}>
                  {vinculando ? 'Vinculando...' : 'Vincular docente'}
                </Button>
              </div>
            </form>

            {vinculosSessao.length > 0 && (
              <div className="space-y-2 border-t border-zinc-100 pt-4">
                <p className="text-xs font-medium text-zinc-500">
                  Vínculos registrados nesta sessão
                </p>
                <ul className="divide-y divide-zinc-100 rounded-lg border border-zinc-200">
                  {vinculosSessao.map((item) => (
                    <li
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-sm"
                    >
                      <span className="font-medium text-zinc-900">
                        {item.professorLabel}
                      </span>
                      <div className="flex items-center gap-2">
                        <Badge variant="neutral">
                          {item.vinculo === 'substituto' ? 'Substituto' : 'Auxiliar'}
                        </Badge>
                        <span className="text-xs text-zinc-500">
                          {formatarValidade(item.validoAte)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </section>
  );
}
