import { describe, expect, it } from 'vitest';
import { escaparHtml, montarEmailRecuperacaoSenha } from './templates';

describe('core/email/templates', () => {
  describe('escaparHtml', () => {
    it('escapa corretamente &, <, >, " e \'', () => {
      expect(escaparHtml(`Tom & Jerry <script>"alerta"</script> 'ok'`)).toBe(
        'Tom &amp; Jerry &lt;script&gt;&quot;alerta&quot;&lt;/script&gt; &#39;ok&#39;'
      );
    });

    it('mantém strings sem caracteres especiais inalteradas', () => {
      expect(escaparHtml('Maria da Silva 2026')).toBe('Maria da Silva 2026');
    });
  });

  describe('montarEmailRecuperacaoSenha', () => {
    it('escapa payloads XSS em nome e linkRecuperacao no campo html', () => {
      const nomeMalicioso = `Ana <script>alert(1)</script> "Prof" & 'Admin'`;
      const linkMalicioso =
        'https://escola.exemplo/redefinir?token=abc&next="><script>alert(1)</script>';

      const mensagem = montarEmailRecuperacaoSenha({
        to: 'ana@escola.exemplo',
        nome: nomeMalicioso,
        linkRecuperacao: linkMalicioso,
      });

      expect(mensagem.html).not.toContain('<script>alert(1)</script>');
      expect(mensagem.html).not.toContain('href="https://escola.exemplo/redefinir?token=abc&next=">');
      expect(mensagem.html).toContain(
        '&lt;script&gt;alert(1)&lt;/script&gt; &quot;Prof&quot; &amp; &#39;Admin&#39;'
      );
      expect(mensagem.html).toContain(
        'href="https://escola.exemplo/redefinir?token=abc&amp;next=&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;"'
      );
    });

    it('preserva destinatário, assunto e versão texto puro contendo o link original', () => {
      const linkOriginal = 'https://escola.exemplo/redefinir?token=xyz123&origem=web';
      const mensagem = montarEmailRecuperacaoSenha({
        to: 'aluno@escola.exemplo',
        nome: 'Carlos Eduardo',
        linkRecuperacao: linkOriginal,
      });

      expect(mensagem.to).toBe('aluno@escola.exemplo');
      expect(mensagem.subject).toBe('Redefinição de senha — Plataforma de Entregáveis');
      expect(mensagem.text).toContain('Olá, Carlos Eduardo.');
      expect(mensagem.text).toContain(linkOriginal);
    });
  });
});
