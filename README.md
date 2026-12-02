# Plataforma de Entregáveis — v1.0.0

Aplicação web full-stack para gestão escolar de turmas, atividades e entregas de estudantes com controle de acesso por perfil (RBAC), armazenamento privado via *Signed URLs* e trilha de auditoria.

---

## Visão Geral e Perfis de Acesso

A plataforma unifica o fluxo de entrega e revisão de atividades em três perfis sobre a tabela `usuarios`:

- **Administrador (`admin`)**
  - Cadastra e gerencia contas de professores (ativação, desativação e redefinição de senha temporária).
  - Visualiza todas as turmas ativas, vincula professores substitutos/auxiliares (com data de expiração opcional) e acompanha a trilha de auditoria em `/admin`.
  - Também acessa o painel docente (`/professor`) para gestão de turmas, atividades e revisões.
- **Professor (`professor`)**
  - Gerencia turmas sob sua titularidade ou atuação como substituto/auxiliar em `/professor`.
  - Cria, edita, publica, encerra e arquiva atividades com prazo e regra de atraso.
  - Cadastra e matricula alunos (emitindo senha temporária de exibição única), gerencia status de matrícula e revisa entregas (`recebida`, `ajustes_solicitados`, `aprovada`) com parecer e download seguro de anexos.
- **Aluno (`aluno`)**
  - Acessa com login fornecido pela escola (ou e-mail) e passa por troca obrigatória de senha no primeiro acesso (`/trocar-senha`).
  - Visualiza turmas matriculadas e atividades publicadas/encerradas em `/aluno`.
  - Envia e edita entregas em texto com anexos privados enquanto a submissão está liberada (`enviada` ou `ajustes_solicitados`), acompanha o parecer do professor e baixa seus arquivos.

> **Minimização de dados (LGPD):** senhas temporárias são geradas no servidor com `node:crypto`, exibidas uma única vez na resposta e nunca persistidas em texto puro nem registradas em logs.

---

## Arquitetura

O projeto adota um monólito modular no padrão ***Functional Core, Imperative Shell***, mantendo o domínio 100% isolado do framework web para facilitar extração futura para API dedicada ou integração com cliente mobile:

- **Domínio puro (`src/core/` e `src/modules/`):** zero imports de `next/*`, enforçado automaticamente via regra `no-restricted-imports` no ESLint.
- **Separação Service / Repository:** queries e transações ficam encapsuladas em `repository.ts`; validação de entrada (Zod), RBAC, ownership e auditoria residem em `service.ts` e `policy.ts`.
- **Proteção de rotas no Next.js 16 (`src/proxy.ts` + `src/lib/proxy-policy.ts`):** intercepta as rotas da v1.0, impõe o redirecionamento obrigatório de primeiro acesso (`/trocar-senha`) e isola os painéis por papel, mantendo `/api/*` livres para retornar erros JSON padronizados.
- **Segurança de dados e arquivos:**
  - *Row Level Security* (RLS) habilitado nas tabelas do PostgreSQL via migração versionada (`drizzle/`).
  - Bucket privado no Supabase Storage (`entregaveis`) com fluxo de 3 etapas para upload (*Signed Upload URL* -> `PUT` direto no Storage -> registro validado de metadados) e download exclusivamente via *Signed URL* temporária após validação de acesso.
  - Trilha de auditoria *append-only* (`audit_logs`) para operações administrativas e revisões docentes.

```text
src/
├── core/
│   ├── auth/          # Matriz RBAC, erros de domínio e provedor Supabase Auth Admin
│   ├── db/            # Conexão Drizzle ORM (postgres.js) e schemas relacionais
│   ├── email/         # Provedor de e-mail transacional (Resend + fallback dev) e templates
│   └── storage/       # Política de arquivos (MIME/25 MB) e Signed URLs privadas
├── modules/           # Domínio puro (sem imports de next/*)
│   ├── atividades/
│   ├── auditoria/
│   ├── matriculas/
│   ├── submissoes/
│   ├── turmas/
│   └── usuarios/
├── components/
│   ├── layout/        # AuthShell, AppShell e LogoutButton
│   ├── shared/        # SenhaTemporariaModal (exibição única)
│   └── ui/            # Primitivos acessíveis (Alert, Badge, Button, Card, Input, Modal, Select, Textarea)
├── lib/               # Sessão SSR, api-client, upload-anexo, http handler e proxy-policy
├── proxy.ts           # Proxy de proteção de rotas (Next.js 16)
└── app/               # Páginas App Router e Route Handlers (/api/v1/*)
```

---

## Stack Principal

- **Runtime & Linguagem:** Node.js 22 LTS (`.nvmrc`), TypeScript 5 em modo estrito (`noUncheckedIndexedAccess: true`)
- **Framework Web & UI:** Next.js 16 (App Router), React 19, Tailwind CSS 4
- **Dados & Validação:** PostgreSQL, Drizzle ORM `1.0.0-rc.4` (`postgres.js` com `prepare: false`), Zod 4
- **Autenticação, Storage & E-mail:** Supabase Auth (`@supabase/ssr`), Supabase Storage privado, Resend (opcional em desenvolvimento)
- **Qualidade & CI:** Vitest 5, ESLint 9 (`eslint-config-next`), GitHub Actions (`.github/workflows/ci.yml`)

---

## Mapa de Rotas

### Interface (App Router)

| Rota | Acesso | Descrição |
| --- | --- | --- |
| `/` | Público / Autenticado | Redireciona para `/entrar`, `/trocar-senha` ou painel inicial do perfil |
| `/entrar` | Público | Login unificado por e-mail ou login institucional |
| `/recuperar-senha` | Público | Solicitação de link de recuperação (docentes e admin) |
| `/redefinir-senha` | Link de recuperação | Definição de nova senha via token do Supabase Auth |
| `/trocar-senha` | Autenticado (1º acesso) | Troca obrigatória de senha temporária |
| `/admin` | `admin` | Gestão de professores e trilha de auditoria |
| `/professor` | `professor`, `admin` | Listagem e criação de turmas |
| `/professor/turmas/[id]` | `professor`, `admin` | Gestão de atividades, alunos/matrículas e vínculo docente |
| `/professor/atividades/[id]` | `professor`, `admin` | Revisão de submissões, parecer e download de anexos |
| `/aluno` | `aluno` | Turmas matriculadas e atividades publicadas/encerradas |
| `/aluno/atividades/[id]` | `aluno` | Envio/edição de resposta, parecer do professor e anexos privados |

### API REST (`/api/v1/*`)

- **Autenticação:** `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me`, `POST /api/v1/auth/trocar-senha`, `POST /api/v1/auth/recuperar-senha`
- **Usuários & Auditoria:** `GET/POST /api/v1/usuarios/professores`, `POST /api/v1/usuarios/alunos`, `PATCH /api/v1/usuarios/[id]/status`, `POST /api/v1/usuarios/[id]/reset-senha`, `GET /api/v1/auditoria`
- **Turmas & Matrículas:** `GET/POST /api/v1/turmas`, `GET /api/v1/aluno/turmas`, `GET/POST /api/v1/turmas/[id]/alunos`, `PATCH /api/v1/turmas/[id]/alunos/[alunoId]`, `POST /api/v1/turmas/[id]/docentes`
- **Atividades, Submissões & Anexos:** `GET/POST /api/v1/turmas/[id]/atividades`, `PATCH/DELETE /api/v1/atividades/[id]`, `GET/PUT /api/v1/atividades/[id]/submissoes`, `GET /api/v1/atividades/[id]/minha-submissao`, `PATCH /api/v1/submissoes/[id]/revisao`, `POST /api/v1/submissoes/[id]/anexos/upload-url`, `POST /api/v1/submissoes/[id]/anexos`, `DELETE /api/v1/anexos/[id]`, `GET /api/v1/anexos/[id]/download`

---

## Configuração Local

### Pré-requisitos
- Node.js 22 LTS (veja `.nvmrc`)
- Projeto no [Supabase](https://supabase.com) com PostgreSQL, Auth e um bucket privado de Storage chamado `entregaveis` (ou outro nome configurado em `SUPABASE_STORAGE_BUCKET`)

### Passo a passo

1. Clone o repositório e instale as dependências:
   ```bash
   git clone https://github.com/vieirajjoao/Plataforma-Entregaveis-TCC.git
   cd Plataforma-Entregaveis-TCC
   npm ci
   ```

2. Crie o arquivo `.env` a partir do modelo:
   ```bash
   cp .env.example .env
   ```
   Preencha as variáveis obrigatórias:
   - `DATABASE_URL` — string de conexão PostgreSQL (pooler / PgBouncer)
   - `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY` — credenciais públicas do projeto Supabase
   - `SUPABASE_SERVICE_ROLE_KEY` — chave administrativa (uso exclusivo no servidor)
   - `NEXT_PUBLIC_APP_URL` — URL base da aplicação (ex.: `http://localhost:3000`)

   Variáveis opcionais:
   - `SUPABASE_STORAGE_BUCKET` — nome do bucket privado (padrão: `entregaveis`)
   - `RESEND_API_KEY` e `EMAIL_FROM` — envio de e-mail transacional em produção (em desenvolvimento, se omitidas, o provedor registra apenas destinatário e assunto no console)

3. Aplique as migrações versionadas do Drizzle no banco:
   ```bash
   npm run db:migrate
   ```

4. Crie o administrador inicial (idempotente):
   ```bash
   SEED_ADMIN_NOME="Coordenação" \
   SEED_ADMIN_EMAIL="admin@escola.edu.br" \
   SEED_ADMIN_PASSWORD="sua-senha-segura-aqui" \
   npm run db:seed:admin
   ```

5. Inicie o servidor de desenvolvimento:
   ```bash
   npm run dev
   ```
   Acesse `http://localhost:3000` (redireciona automaticamente para `/entrar`).

---

## Scripts de Validação

```bash
# Testes unitários e de contrato (Vitest)
npm test

# Verificação estrita de tipos (TypeScript)
npx tsc --noEmit

# Lint e regra de isolamento de arquitetura (ESLint)
npm run lint

# Build de produção (pode ser validado com variáveis dummy em memória)
DATABASE_URL="postgresql://dummy:dummy@localhost:5432/dummy" \
NEXT_PUBLIC_SUPABASE_URL="https://dummy.supabase.co" \
NEXT_PUBLIC_SUPABASE_ANON_KEY="dummy-anon-key" \
NEXT_PUBLIC_APP_URL="http://localhost:3000" \
npm run build
```
