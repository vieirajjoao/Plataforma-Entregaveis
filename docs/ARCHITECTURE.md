# Arquitetura da Plataforma de Entregáveis — v1.0

## Visão Geral
Monólito modular em **Next.js 16 (App Router)** projetado para operar em produção escolar com baixo custo operacional, mantendo o domínio 100% desacoplado do framework web para permitir extração futura para uma API dedicada (Fastify/NestJS) ou integração com aplicativo mobile.

## Fluxo de Branches (Git Flow Simplificado)
- `main`: código estável de produção (marco congelado do MVP na tag `v0.1.0-mvp`).
- `develop`: branch de integração das entregas da v1.0.
- `feat/*`, `fix/*`, `chore/*`: branches curtas de trabalho que entram via Pull Request para `develop`.

## Estrutura de Diretórios (Alvo v1.0)
```text
src/
├── core/
│   ├── auth/          # Matriz RBAC, tipos de sessão e erros de domínio
│   ├── db/            # Conexão Drizzle, schemas v2 e migrations
│   ├── email/         # Provedor de e-mail transacional (Resend/Brevo)
│   └── storage/       # Interface de Storage privado (Signed URLs)
├── modules/           # Domínio puro (ZERO imports de next/*)
│   ├── usuarios/      # schema.ts (Zod), repository.ts, service.ts
│   ├── turmas/        # incl. policy.ts (titularidade + substitutos)
│   ├── matriculas/
│   ├── atividades/
│   ├── submissoes/    # incl. policy.ts (trava por status)
│   └── auditoria/     # registro append-only em audit_logs
└── app/               # Camada fina de entrega (UI, Actions e /api/v1)

Regras de Negócio da v1.0
Perfis e RBAC: tabela unificada usuarios com role (admin, professor, aluno). Sem coleta de idade (minimização de dados — LGPD Art. 14).

Titularidade e Substituição de Docentes:

Toda turma possui exatamente um professorResponsavelId obrigatório.

Professores substitutos ou auxiliares recebem acesso via turma_docentes com expiração opcional (validoAte).

Acesso docente válido: role === 'admin' OR professorResponsavelId === user.id OR registro ativo em turma_docentes não expirado.

Ciclo de Vida das Entregas (submissoes):

Status possíveis: enviada, recebida, ajustes_solicitados, aprovada.

O aluno pode editar texto e anexos apenas enquanto o status estiver em ['enviada', 'ajustes_solicitados'].

Ao marcar como recebida, o sistema registra recebidoPorId e recebidoEm e bloqueia novas edições do aluno (salvo se o docente alterar para ajustes_solicitados).

Credenciais de Alunos:

Senha temporária gerada com node:crypto no servidor, nunca persistida em texto puro no banco (precisaTrocarSenha = true).

Exibida uma única vez na resposta da criação ou reset solicitado pelo docente/admin, com evento gravado em audit_logs (sem incluir a senha nos metadados).

Anexos: armazenados em bucket privado; tabela anexos persiste storageKey, mimeType e tamanhoBytes.