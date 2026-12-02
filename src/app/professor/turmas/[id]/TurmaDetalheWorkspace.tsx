'use client';

import { useState } from 'react';
import Link from 'next/link';
import type { SessionActor } from '@/src/core/auth';
import { Badge } from '@/src/components/ui';
import { AlunosTab } from './AlunosTab';
import { AtividadesTab } from './AtividadesTab';
import { DocentesTab } from './DocentesTab';

export interface TurmaResumo {
  id: string;
  nome: string;
  sala: string;
  periodoLetivo: string;
  professorResponsavelId: string;
}

interface TurmaDetalheWorkspaceProps {
  turma: TurmaResumo;
  actorId: string;
  actorRole: SessionActor['role'];
}

type AbaTurma = 'atividades' | 'alunos' | 'docentes';

const ABAS: Array<{ id: AbaTurma; label: string }> = [
  { id: 'atividades', label: 'Atividades' },
  { id: 'alunos', label: 'Alunos' },
  { id: 'docentes', label: 'Docentes' },
];

export function TurmaDetalheWorkspace({
  turma,
  actorId,
  actorRole,
}: TurmaDetalheWorkspaceProps) {
  const [abaAtiva, setAbaAtiva] = useState<AbaTurma>('atividades');
  const [abasMontadas, setAbasMontadas] = useState<Record<AbaTurma, boolean>>({
    atividades: true,
    alunos: false,
    docentes: false,
  });

  function selecionarAba(aba: AbaTurma) {
    setAbaAtiva(aba);
    setAbasMontadas((prev) => (prev[aba] ? prev : { ...prev, [aba]: true }));
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Caminho de navegação" className="flex items-center gap-2 text-sm">
          <Link
            href="/professor"
            className="text-zinc-500 transition-colors hover:text-zinc-900"
          >
            Minhas turmas
          </Link>
          <span aria-hidden="true" className="text-zinc-400">
            /
          </span>
          <span className="font-medium text-zinc-900">{turma.nome}</span>
        </nav>

        <div className="flex items-center gap-2 text-xs text-zinc-500">
          <Badge variant="neutral">Sala {turma.sala}</Badge>
          <Badge variant="neutral">{turma.periodoLetivo}</Badge>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Seções da turma"
        className="flex items-center gap-2 border-b border-zinc-200"
      >
        {ABAS.map((aba) => {
          const selecionada = abaAtiva === aba.id;
          return (
            <button
              key={aba.id}
              type="button"
              role="tab"
              aria-selected={selecionada}
              aria-controls={`painel-turma-${aba.id}`}
              id={`aba-turma-${aba.id}`}
              onClick={() => selecionarAba(aba.id)}
              className={[
                '-mb-px border-b-2 px-3 py-2.5 text-sm font-medium transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/20',
                selecionada
                  ? 'border-zinc-900 text-zinc-900'
                  : 'border-transparent text-zinc-500 hover:border-zinc-300 hover:text-zinc-900',
              ].join(' ')}
            >
              {aba.label}
            </button>
          );
        })}
      </div>

      <div
        id="painel-turma-atividades"
        role="tabpanel"
        aria-labelledby="aba-turma-atividades"
        hidden={abaAtiva !== 'atividades'}
      >
        <AtividadesTab turmaId={turma.id} />
      </div>

      {abasMontadas.alunos && (
        <div
          id="painel-turma-alunos"
          role="tabpanel"
          aria-labelledby="aba-turma-alunos"
          hidden={abaAtiva !== 'alunos'}
        >
          <AlunosTab turmaId={turma.id} />
        </div>
      )}

      {abasMontadas.docentes && (
        <div
          id="painel-turma-docentes"
          role="tabpanel"
          aria-labelledby="aba-turma-docentes"
          hidden={abaAtiva !== 'docentes'}
        >
          <DocentesTab
            turmaId={turma.id}
            professorResponsavelId={turma.professorResponsavelId}
            actorId={actorId}
            actorRole={actorRole}
          />
        </div>
      )}
    </div>
  );
}
