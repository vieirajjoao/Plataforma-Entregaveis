import { describe, expect, it } from 'vitest';
import type { SessionActor } from '@/src/core/auth';
import { decidirAcessoRotaV1, rotaExigeVerificacaoV1 } from './proxy-policy';

function criarAtor(overrides: Partial<SessionActor> = {}): SessionActor {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    authUserId: '22222222-2222-4222-8222-222222222222',
    nome: 'Usuário Teste',
    role: 'aluno',
    ativo: true,
    precisaTrocarSenha: false,
    ...overrides,
  };
}

describe('lib/proxy-policy', () => {
  describe('rotaExigeVerificacaoV1', () => {
    it('retorna false para rotas /api/*, raiz e rotas públicas fora do escopo protegido', () => {
      for (const rota of ['/api/v1/turmas', '/api/v1/auth/login', '/', '/redefinir-senha', '/sobre']) {
        expect(rotaExigeVerificacaoV1(rota)).toBe(false);
      }
    });

    it('retorna true para rotas protegidas e de autenticação da v1.0', () => {
      for (const rota of [
        '/admin',
        '/admin/turmas',
        '/professor',
        '/aluno',
        '/trocar-senha',
        '/entrar',
        '/recuperar-senha',
      ]) {
        expect(rotaExigeVerificacaoV1(rota)).toBe(true);
      }
    });
  });

  describe('decidirAcessoRotaV1', () => {
    it('sempre permite /api/* e rotas públicas/desconhecidas independente do ator', () => {
      const atores: Array<SessionActor | null> = [
        null,
        criarAtor({ ativo: false }),
        criarAtor({ precisaTrocarSenha: true }),
        criarAtor({ role: 'admin' }),
      ];

      for (const ator of atores) {
        for (const rota of ['/api/v1/auth/me', '/', '/redefinir-senha', '/sobre']) {
          expect(decidirAcessoRotaV1(rota, ator)).toEqual({ tipo: 'permitir' });
        }
      }
    });

    it('sem sessão ou com conta inativa permite /entrar e /recuperar-senha e redireciona painéis e /trocar-senha para /entrar', () => {
      const atoresBloqueados: Array<SessionActor | null> = [
        null,
        criarAtor({ role: 'professor', ativo: false }),
        criarAtor({ role: 'aluno', ativo: false, precisaTrocarSenha: true }),
      ];

      for (const ator of atoresBloqueados) {
        expect(decidirAcessoRotaV1('/entrar', ator)).toEqual({ tipo: 'permitir' });
        expect(decidirAcessoRotaV1('/recuperar-senha', ator)).toEqual({ tipo: 'permitir' });

        for (const rotaProtegida of ['/admin', '/professor', '/aluno', '/trocar-senha']) {
          expect(decidirAcessoRotaV1(rotaProtegida, ator)).toEqual({
            tipo: 'redirecionar',
            destino: '/entrar',
          });
        }
      }
    });

    it('com precisaTrocarSenha = true permite /trocar-senha e redireciona painéis e /entrar para /trocar-senha', () => {
      const ator = criarAtor({ role: 'aluno', ativo: true, precisaTrocarSenha: true });

      expect(decidirAcessoRotaV1('/trocar-senha', ator)).toEqual({ tipo: 'permitir' });

      for (const rota of ['/admin', '/professor', '/aluno', '/entrar', '/recuperar-senha']) {
        expect(decidirAcessoRotaV1(rota, ator)).toEqual({
          tipo: 'redirecionar',
          destino: '/trocar-senha',
        });
      }
    });

    it('com precisaTrocarSenha = false redireciona /entrar, /recuperar-senha e /trocar-senha para a rota inicial do perfil', () => {
      const perfis: Array<{ role: SessionActor['role']; rotaInicial: string }> = [
        { role: 'admin', rotaInicial: '/admin' },
        { role: 'professor', rotaInicial: '/professor' },
        { role: 'aluno', rotaInicial: '/aluno' },
      ];

      for (const { role, rotaInicial } of perfis) {
        const ator = criarAtor({ role, ativo: true, precisaTrocarSenha: false });

        for (const rota of ['/entrar', '/recuperar-senha', '/trocar-senha']) {
          expect(decidirAcessoRotaV1(rota, ator)).toEqual({
            tipo: 'redirecionar',
            destino: rotaInicial,
          });
        }
      }
    });

    it('aplica controle de acesso por role entre /admin, /professor e /aluno', () => {
      const admin = criarAtor({ role: 'admin' });
      expect(decidirAcessoRotaV1('/admin', admin)).toEqual({ tipo: 'permitir' });
      expect(decidirAcessoRotaV1('/admin/turmas', admin)).toEqual({ tipo: 'permitir' });
      expect(decidirAcessoRotaV1('/professor', admin)).toEqual({ tipo: 'permitir' });
      expect(decidirAcessoRotaV1('/aluno', admin)).toEqual({
        tipo: 'redirecionar',
        destino: '/admin',
      });

      const professor = criarAtor({ role: 'professor' });
      expect(decidirAcessoRotaV1('/professor', professor)).toEqual({ tipo: 'permitir' });
      expect(decidirAcessoRotaV1('/admin', professor)).toEqual({
        tipo: 'redirecionar',
        destino: '/professor',
      });
      expect(decidirAcessoRotaV1('/aluno', professor)).toEqual({
        tipo: 'redirecionar',
        destino: '/professor',
      });

      const aluno = criarAtor({ role: 'aluno' });
      expect(decidirAcessoRotaV1('/aluno', aluno)).toEqual({ tipo: 'permitir' });
      expect(decidirAcessoRotaV1('/admin', aluno)).toEqual({
        tipo: 'redirecionar',
        destino: '/aluno',
      });
      expect(decidirAcessoRotaV1('/professor', aluno)).toEqual({
        tipo: 'redirecionar',
        destino: '/aluno',
      });
    });
  });
});
