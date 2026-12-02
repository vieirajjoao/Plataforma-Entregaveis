'use client';

import { useState } from 'react';
import { AuditoriaSection } from './AuditoriaSection';
import { ProfessoresSection } from './ProfessoresSection';

type AbaAdmin = 'professores' | 'auditoria';

const ABAS: Array<{ id: AbaAdmin; label: string }> = [
  { id: 'professores', label: 'Professores' },
  { id: 'auditoria', label: 'Auditoria' },
];

export function AdminWorkspace() {
  const [abaAtiva, setAbaAtiva] = useState<AbaAdmin>('professores');

  return (
    <div className="space-y-6">
      <div
        role="tablist"
        aria-label="Seções do painel administrativo"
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
              aria-controls={`painel-admin-${aba.id}`}
              id={`aba-admin-${aba.id}`}
              onClick={() => setAbaAtiva(aba.id)}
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
        id="painel-admin-professores"
        role="tabpanel"
        aria-labelledby="aba-admin-professores"
        hidden={abaAtiva !== 'professores'}
      >
        <ProfessoresSection />
      </div>

      {abaAtiva === 'auditoria' && (
        <div
          id="painel-admin-auditoria"
          role="tabpanel"
          aria-labelledby="aba-admin-auditoria"
        >
          <AuditoriaSection />
        </div>
      )}
    </div>
  );
}
