'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, type ButtonProps } from '@/src/components/ui';
import { apiRequest } from '@/src/lib/api-client';

export interface LogoutButtonProps {
  variant?: Extract<ButtonProps['variant'], 'ghost' | 'secondary'>;
  size?: ButtonProps['size'];
  className?: string;
}

export function LogoutButton({
  variant = 'ghost',
  size = 'sm',
  className,
}: LogoutButtonProps) {
  const router = useRouter();
  const [saindo, setSaindo] = useState(false);

  async function handleLogout() {
    setSaindo(true);

    try {
      await apiRequest<{ ok: boolean }>('/api/v1/auth/logout', {
        method: 'POST',
      });
      router.replace('/entrar');
      router.refresh();
    } catch {
      router.replace('/entrar');
      router.refresh();
      setSaindo(false);
    }
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      loading={saindo}
      onClick={handleLogout}
      className={className}
    >
      {saindo ? 'Saindo...' : 'Sair'}
    </Button>
  );
}
