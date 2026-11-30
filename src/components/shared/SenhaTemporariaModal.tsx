'use client';

import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Modal } from '@/src/components/ui';

export interface SenhaTemporariaModalProps {
  open: boolean;
  onClose: () => void;
  titulo: string;
  nomeUsuario: string;
  identificadorLabel: string;
  identificadorValor: string;
  senhaTemporaria: string;
}

export function SenhaTemporariaModal({
  open,
  onClose,
  titulo,
  nomeUsuario,
  identificadorLabel,
  identificadorValor,
  senhaTemporaria,
}: SenhaTemporariaModalProps) {
  const [copiada, setCopiada] = useState(false);
  const [erroCopia, setErroCopia] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  async function handleCopiar() {
    setErroCopia(false);
    try {
      await navigator.clipboard.writeText(senhaTemporaria);
      setCopiada(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopiada(false), 2500);
    } catch {
      setErroCopia(true);
    }
  }

  function handleConfirmarFechamento() {
    setCopiada(false);
    setErroCopia(false);
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={handleConfirmarFechamento}
      closeable={false}
      title={titulo}
      description={`Credenciais temporárias para ${nomeUsuario}.`}
      footer={
        <Button type="button" onClick={handleConfirmarFechamento}>
          Já anotei a senha
        </Button>
      }
    >
      <div className="space-y-4">
        <Alert variant="warning" title="Exibição única">
          Esta senha temporária não poderá ser visualizada novamente após fechar esta janela.
          O usuário deverá criar uma nova senha no primeiro acesso.
        </Alert>

        <div className="space-y-3 rounded-lg border border-zinc-200 bg-zinc-50 p-4">
          <div className="space-y-0.5">
            <p className="text-xs font-medium text-zinc-500">{identificadorLabel}</p>
            <p className="font-mono text-sm text-zinc-900 select-all">{identificadorValor}</p>
          </div>

          <div className="border-t border-zinc-200 pt-3">
            <p className="mb-1 text-xs font-medium text-zinc-500">Senha temporária</p>
            <div className="flex items-center justify-between gap-3">
              <code className="break-all font-mono text-base font-semibold tracking-wide text-zinc-900 select-all">
                {senhaTemporaria}
              </code>
              <Button type="button" variant="secondary" size="sm" onClick={handleCopiar}>
                {copiada ? 'Copiada' : 'Copiar'}
              </Button>
            </div>
            {erroCopia && (
              <p className="mt-1.5 text-xs text-amber-800">
                Não foi possível copiar automaticamente. Selecione e copie a senha acima.
              </p>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}