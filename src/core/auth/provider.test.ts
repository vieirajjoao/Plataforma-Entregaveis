import { describe, expect, it } from 'vitest';
import { gerarSenhaTemporaria } from './provider';

const ALFABETO_SEGURO = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
const CARACTERES_AMBIGUOS = ['0', 'O', '1', 'l', 'I'];

describe('core/auth/provider', () => {
  describe('gerarSenhaTemporaria', () => {
    it('gera senha com tamanho padrão de 12 caracteres', () => {
      const senha = gerarSenhaTemporaria();
      expect(senha).toHaveLength(12);
    });

    it('respeita tamanhos customizados', () => {
      expect(gerarSenhaTemporaria(8)).toHaveLength(8);
      expect(gerarSenhaTemporaria(10)).toHaveLength(10);
      expect(gerarSenhaTemporaria(24)).toHaveLength(24);
    });

    it('utiliza apenas caracteres do alfabeto seguro e exclui caracteres ambíguos (0, O, 1, l, I)', () => {
      const amostra = Array.from({ length: 50 }, () => gerarSenhaTemporaria(32)).join('');

      for (const char of amostra) {
        expect(ALFABETO_SEGURO).toContain(char);
      }

      for (const ambiguo of CARACTERES_AMBIGUOS) {
        expect(amostra).not.toContain(ambiguo);
      }
    });

    it('produz valores distintos em chamadas consecutivas', () => {
      const geradas = new Set(Array.from({ length: 20 }, () => gerarSenhaTemporaria(12)));
      expect(geradas.size).toBe(20);
    });
  });
});
