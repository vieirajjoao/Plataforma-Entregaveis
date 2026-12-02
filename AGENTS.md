<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Regras do Repositório — Plataforma de Entregáveis (v1.0)

Antes de propor ou alterar código estrutural, leia `docs/ARCHITECTURE.md`.

## 1. Stack e Padrões Obrigatórios
- **Runtime:** Node.js 22 LTS (`.nvmrc`).
- **Framework Web:** Next.js 16 (App Router) + React 19 + TypeScript estrito (proibido usar `any`).
- **Dados:** PostgreSQL + Drizzle ORM `1.0.0-rc.4` (`postgres.js` com `prepare: false`) + validação de entrada com `Zod`.
- **Auth & Storage:** Supabase Auth (`@supabase/ssr`) + Object Storage privado com *Signed URLs*.
- **Idioma:** código, comentários técnicos, mensagens de UI e commits semânticos em **português (pt-BR)**, seguindo a convenção já adotada no projeto (`feat:`, `fix:`, `chore:`, `docs:`, `refactor:`).

## 2. Regra de Ouro de Arquitetura (Isolamento para API Futura)
- Toda lógica de negócio, validação, políticas de acesso (RBAC/Ownership) e queries do banco deve residir em `src/core/` e `src/modules/`.
- **PROIBIDO** importar qualquer módulo de `next/*` (`next/headers`, `next/navigation`, `next/cache`, `next/server`) dentro de `src/core/` ou `src/modules/`.
- `src/app/actions/` e `src/app/api/v1/` devem ser camadas finas: apenas leem a sessão, chamam o serviço em `src/modules/`, tratam erros de domínio e retornam resposta/revalidação.
- Separação Service/Repository: nenhum service.ts em src/modules/ deve importar @/src/core/db diretamente; toda query e transação fica encapsulada em repository.ts.
- Semântica de erros de domínio: use NotFoundError (404) apenas quando o recurso não existir (ou estiver arquivado); quando o recurso existir mas pertencer a outro usuário/turma, use ForbiddenError (403).
## 3. Segurança, LGPD e Banco de Dados
- **Autorização obrigatória:** nunca confie em IDs de usuário (`alunoId`, `professorId`, `authUserId`) enviados por `FormData`, body ou query string para definir o ator da ação; extraia sempre da sessão autenticada no servidor.
- **RBAC + Ownership:** valide sempre o papel (`admin`, `professor`, `aluno`) e o vínculo do registro (titularidade ou `turma_docentes` ativo e dentro de `validoAte`).
- **Senhas temporárias:** NUNCA salve senhas temporárias em texto puro no banco de dados nem as registre em logs (`console.log` ou `audit_logs`).
- **Anexos privados:** NUNCA use `getPublicUrl()` para arquivos de alunos; salve apenas `storageKey` no banco e gere *Signed URLs* temporárias após validar permissão.
- **Integridade do banco:** use migrações versionadas (`drizzle-kit generate` + `drizzle-kit migrate`). Use `onDelete: 'restrict'` em chaves estrangeiras críticas e *soft delete* (`deletedAt` / `ativo = false`) em entidades acadêmicas.
- **Segredos:** NUNCA leia, imprima, registre em log ou commite arquivos `.env*` reais (exceto `.env.example`), chaves privadas ou tokens (`GH_TOKEN`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`).

## 4. Limites Estritos de Ação do Agente (Aprovação Obrigatória)
O agente **NUNCA** deve executar as ações abaixo sem confirmação explícita do usuário na mensagem atual:
1. **Git / GitHub destrutivo ou em branches protegidas:**
   - `git push` para `main` ou `develop`
   - `git push --force` / `--force-with-lease` em qualquer branch
   - `git reset --hard`, `git clean -fd`, deletar branches remotas ou tags (`v0.1.0-mvp`)
   - `gh pr merge`, `gh repo delete`, `gh release create` ou qualquer escrita via `gh api` (POST/PUT/PATCH/DELETE)
2. **Banco de dados e infraestrutura:**
   - Rodar `drizzle-kit push` ou `drizzle-kit drop`
   - Executar SQL destrutivo (`DROP`, `TRUNCATE`, `DELETE` sem escopo) contra bancos remotos
   - Criar, alterar ou remover recursos no Google Cloud (`gcloud`)
3. **Dependências:**
   - Rodar `npm audit fix --force` ou atualizar major versions sem aprovação prévia

## 5. Fluxo de Trabalho e Validação Obrigatória
- Trabalhe **sempre** na branch de feature atual (nunca diretamente em `main` ou `develop`).
- Antes de concluir qualquer alteração de código, execute e confirme passagem limpa em:
  1. `npm test`
  2. `npx tsc --noEmit`
  3. `npm run lint`
  4. Build de produção com variáveis dummy em memória (sem criar `.env` real):
     ```bash
     DATABASE_URL="postgresql://dummy:dummy@localhost:5432/dummy" \
     NEXT_PUBLIC_SUPABASE_URL="[https://dummy.supabase.co](https://dummy.supabase.co)" \
     NEXT_PUBLIC_SUPABASE_ANON_KEY="dummy-anon-key" \
     NEXT_PUBLIC_APP_URL="http://localhost:3000"
     npm run build
     ```
- Ao finalizar uma tarefa, apresente um resumo objetivo dos arquivos alterados, decisões tomadas e resultados das validações antes de qualquer `git commit` ou `git push`.