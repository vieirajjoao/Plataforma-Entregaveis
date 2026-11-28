CREATE TYPE "atividade_status" AS ENUM('rascunho', 'publicada', 'encerrada');--> statement-breakpoint
CREATE TYPE "docente_vinculo" AS ENUM('substituto', 'auxiliar');--> statement-breakpoint
CREATE TYPE "matricula_status" AS ENUM('ativa', 'concluida', 'trancada', 'removida');--> statement-breakpoint
CREATE TYPE "submissao_status" AS ENUM('enviada', 'recebida', 'ajustes_solicitados', 'aprovada');--> statement-breakpoint
CREATE TYPE "user_role" AS ENUM('admin', 'professor', 'aluno');--> statement-breakpoint
CREATE TABLE "usuarios" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"auth_user_id" uuid NOT NULL UNIQUE,
	"nome" varchar(255) NOT NULL,
	"email" varchar(255) UNIQUE,
	"login" varchar(100) UNIQUE,
	"role" "user_role" NOT NULL,
	"precisa_trocar_senha" boolean DEFAULT false NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "turma_docentes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"turma_id" uuid NOT NULL,
	"professor_id" uuid NOT NULL,
	"vinculo" "docente_vinculo" DEFAULT 'substituto'::"docente_vinculo" NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"valido_ate" timestamp with time zone,
	"concedido_por_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "turmas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"nome" varchar(255) NOT NULL,
	"sala" varchar(100) NOT NULL,
	"periodo_letivo" varchar(20) NOT NULL,
	"professor_responsavel_id" uuid NOT NULL,
	"ativa" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "matriculas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"turma_id" uuid NOT NULL,
	"aluno_id" uuid NOT NULL,
	"status" "matricula_status" DEFAULT 'ativa'::"matricula_status" NOT NULL,
	"matriculado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"encerrado_em" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "atividades" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"turma_id" uuid NOT NULL,
	"criado_por_id" uuid NOT NULL,
	"titulo" varchar(255) NOT NULL,
	"descricao" text NOT NULL,
	"data_limite" timestamp with time zone,
	"permite_atraso" boolean DEFAULT true NOT NULL,
	"status" "atividade_status" DEFAULT 'publicada'::"atividade_status" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "anexos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"submissao_id" uuid NOT NULL,
	"nome_original" varchar(255) NOT NULL,
	"storage_key" text NOT NULL UNIQUE,
	"mime_type" varchar(120) NOT NULL,
	"tamanho_bytes" integer NOT NULL,
	"enviado_por_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "submissoes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"atividade_id" uuid NOT NULL,
	"aluno_id" uuid NOT NULL,
	"texto_resposta" text NOT NULL,
	"status" "submissao_status" DEFAULT 'enviada'::"submissao_status" NOT NULL,
	"feedback_professor" text,
	"recebido_por_id" uuid,
	"recebido_em" timestamp with time zone,
	"enviado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"ator_id" uuid NOT NULL,
	"acao" varchar(100) NOT NULL,
	"entidade" varchar(60) NOT NULL,
	"entidade_id" uuid NOT NULL,
	"metadados" jsonb DEFAULT '{}' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "usuarios_role_ativo_idx" ON "usuarios" ("role","ativo");--> statement-breakpoint
CREATE UNIQUE INDEX "turma_docentes_turma_professor_uidx" ON "turma_docentes" ("turma_id","professor_id");--> statement-breakpoint
CREATE INDEX "turma_docentes_professor_ativo_idx" ON "turma_docentes" ("professor_id","ativo");--> statement-breakpoint
CREATE INDEX "turmas_professor_ativa_idx" ON "turmas" ("professor_responsavel_id","ativa");--> statement-breakpoint
CREATE UNIQUE INDEX "matriculas_turma_aluno_uidx" ON "matriculas" ("turma_id","aluno_id");--> statement-breakpoint
CREATE INDEX "matriculas_aluno_status_idx" ON "matriculas" ("aluno_id","status");--> statement-breakpoint
CREATE INDEX "atividades_turma_status_idx" ON "atividades" ("turma_id","status");--> statement-breakpoint
CREATE INDEX "atividades_turma_limite_idx" ON "atividades" ("turma_id","data_limite");--> statement-breakpoint
CREATE INDEX "anexos_submissao_idx" ON "anexos" ("submissao_id");--> statement-breakpoint
CREATE UNIQUE INDEX "submissoes_atividade_aluno_uidx" ON "submissoes" ("atividade_id","aluno_id");--> statement-breakpoint
CREATE INDEX "submissoes_atividade_status_idx" ON "submissoes" ("atividade_id","status");--> statement-breakpoint
CREATE INDEX "audit_logs_ator_idx" ON "audit_logs" ("ator_id");--> statement-breakpoint
CREATE INDEX "audit_logs_entidade_idx" ON "audit_logs" ("entidade","entidade_id");--> statement-breakpoint
ALTER TABLE "turma_docentes" ADD CONSTRAINT "turma_docentes_turma_id_turmas_id_fkey" FOREIGN KEY ("turma_id") REFERENCES "turmas"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "turma_docentes" ADD CONSTRAINT "turma_docentes_professor_id_usuarios_id_fkey" FOREIGN KEY ("professor_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "turma_docentes" ADD CONSTRAINT "turma_docentes_concedido_por_id_usuarios_id_fkey" FOREIGN KEY ("concedido_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "turmas" ADD CONSTRAINT "turmas_professor_responsavel_id_usuarios_id_fkey" FOREIGN KEY ("professor_responsavel_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "matriculas" ADD CONSTRAINT "matriculas_turma_id_turmas_id_fkey" FOREIGN KEY ("turma_id") REFERENCES "turmas"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "matriculas" ADD CONSTRAINT "matriculas_aluno_id_usuarios_id_fkey" FOREIGN KEY ("aluno_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "atividades" ADD CONSTRAINT "atividades_turma_id_turmas_id_fkey" FOREIGN KEY ("turma_id") REFERENCES "turmas"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "atividades" ADD CONSTRAINT "atividades_criado_por_id_usuarios_id_fkey" FOREIGN KEY ("criado_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "anexos" ADD CONSTRAINT "anexos_submissao_id_submissoes_id_fkey" FOREIGN KEY ("submissao_id") REFERENCES "submissoes"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "anexos" ADD CONSTRAINT "anexos_enviado_por_id_usuarios_id_fkey" FOREIGN KEY ("enviado_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "submissoes" ADD CONSTRAINT "submissoes_atividade_id_atividades_id_fkey" FOREIGN KEY ("atividade_id") REFERENCES "atividades"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "submissoes" ADD CONSTRAINT "submissoes_aluno_id_usuarios_id_fkey" FOREIGN KEY ("aluno_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "submissoes" ADD CONSTRAINT "submissoes_recebido_por_id_usuarios_id_fkey" FOREIGN KEY ("recebido_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_ator_id_usuarios_id_fkey" FOREIGN KEY ("ator_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT;