import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DOMINIO_INTERNO_ALUNO,
  gerarSenhaTemporaria,
  resolverEmailAutenticacao,
} from './provider';

const { generateLinkMock, createClientMock } = vi.hoisted(() => ({
  generateLinkMock: vi.fn(),
  createClientMock: vi.fn(),
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: createClientMock,
}));

const ALFABETO_SEGURO = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
const CARACTERES_AMBIGUOS = ['0', 'O', '1', 'l', 'I'];

async function carregarProvider() {
  const [provider, errors] = await Promise.all([import('./provider'), import('./errors')]);
  return {
    gerarLinkRecuperacaoSenha: provider.gerarLinkRecuperacaoSenha,
    DomainError: errors.DomainError,
  };
}

describe('core/auth/provider', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', undefined);
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', undefined);

    createClientMock.mockReturnValue({
      auth: {
        admin: {
          generateLink: generateLinkMock,
        },
      },
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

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

  describe('resolverEmailAutenticacao', () => {
    it('mantém e normaliza identificadores que já contêm @', () => {
      expect(resolverEmailAutenticacao('  Prof@Escola.com ')).toBe('prof@escola.com');
      expect(resolverEmailAutenticacao('ADMIN@ESCOLA.EDU.BR')).toBe('admin@escola.edu.br');
    });

    it('acrescenta o domínio interno de aluno quando o identificador não contém @', () => {
      expect(resolverEmailAutenticacao(' Joao.Silva ')).toBe(
        `joao.silva@${DOMINIO_INTERNO_ALUNO}`
      );
      expect(resolverEmailAutenticacao('ALUNO_2026')).toBe(
        `aluno_2026@${DOMINIO_INTERNO_ALUNO}`
      );
    });
  });

  describe('gerarLinkRecuperacaoSenha', () => {
    it('lança DomainError (AUTH_CONFIG_ERROR, 500) quando credenciais do Supabase estão ausentes', async () => {
      const { gerarLinkRecuperacaoSenha, DomainError } = await carregarProvider();

      const erro = await gerarLinkRecuperacaoSenha(
        'prof@escola.edu.br',
        'https://app.escola.edu.br/redefinir-senha'
      ).catch((cause: unknown) => cause);

      expect(erro).toBeInstanceOf(DomainError);
      expect(erro).toMatchObject({
        code: 'AUTH_CONFIG_ERROR',
        statusCode: 500,
      });
      expect(createClientMock).not.toHaveBeenCalled();
    });

    it('chama supabase.auth.admin.generateLink e retorna action_link no caminho feliz', async () => {
      vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://projeto-teste.supabase.co');
      vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-role-secret-teste');

      const actionLink = 'https://projeto-teste.supabase.co/auth/v1/verify?token=abc123';
      generateLinkMock.mockResolvedValue({
        data: { properties: { action_link: actionLink } },
        error: null,
      });

      const { gerarLinkRecuperacaoSenha } = await carregarProvider();

      const resultado = await gerarLinkRecuperacaoSenha(
        'prof@escola.edu.br',
        'https://app.escola.edu.br/redefinir-senha'
      );

      expect(resultado).toBe(actionLink);
      expect(createClientMock).toHaveBeenCalledWith(
        'https://projeto-teste.supabase.co',
        'service-role-secret-teste',
        { auth: { autoRefreshToken: false, persistSession: false } }
      );
      expect(generateLinkMock).toHaveBeenCalledWith({
        type: 'recovery',
        email: 'prof@escola.edu.br',
        options: { redirectTo: 'https://app.escola.edu.br/redefinir-senha' },
      });
    });

    it('lança DomainError (AUTH_PROVIDER_ERROR, 502) quando o Supabase retorna erro', async () => {
      vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://projeto-teste.supabase.co');
      vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-role-secret-teste');

      generateLinkMock.mockResolvedValue({
        data: { properties: null },
        error: { message: 'Rate limit exceeded' },
      });

      const { gerarLinkRecuperacaoSenha, DomainError } = await carregarProvider();

      const erro = await gerarLinkRecuperacaoSenha(
        'prof@escola.edu.br',
        'https://app.escola.edu.br/redefinir-senha'
      ).catch((cause: unknown) => cause);

      expect(erro).toBeInstanceOf(DomainError);
      expect(erro).toMatchObject({
        code: 'AUTH_PROVIDER_ERROR',
        statusCode: 502,
      });
    });

    it('lança DomainError (AUTH_PROVIDER_ERROR, 502) quando action_link está ausente', async () => {
      vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://projeto-teste.supabase.co');
      vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-role-secret-teste');

      generateLinkMock.mockResolvedValue({
        data: { properties: {} },
        error: null,
      });

      const { gerarLinkRecuperacaoSenha, DomainError } = await carregarProvider();

      const erro = await gerarLinkRecuperacaoSenha(
        'prof@escola.edu.br',
        'https://app.escola.edu.br/redefinir-senha'
      ).catch((cause: unknown) => cause);

      expect(erro).toBeInstanceOf(DomainError);
      expect(erro).toMatchObject({
        code: 'AUTH_PROVIDER_ERROR',
        statusCode: 502,
      });
    });
  });
});
