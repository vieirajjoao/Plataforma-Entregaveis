import {
  ConflictError,
  exigirAutenticacao,
  exigirPermissao,
  ForbiddenError,
  NotFoundError,
  ValidationError,
  type SessionActor,
} from '@/src/core/auth';
import {
  enviarEmail,
  montarEmailRecuperacaoSenha
} from '@/src/core/email'
import {
  atualizarSenhaAuth,
  criarContaAuth,
  deletarContaAuth,
  gerarSenhaTemporaria,
  gerarLinkRecuperacaoSenha
} from '@/src/core/auth/provider';
import { registrarAuditoria } from '@/src/modules/auditoria/service';
import {
  alunoPertenceATurmaDoProfessor
} from '@/src/modules/matriculas/repository';
import { exigirAcessoDocenteTurma } from '@/src/modules/turmas/policy';
import {
  atualizarStatusAtivo,
  buscarUsuarioPorEmail,
  buscarUsuarioPorId,
  buscarUsuarioPorLogin,
  inserirUsuario,
  listarDocentes,
  marcarTrocaSenha,
  inserirAlunoComMatriculaOpcional
} from './repository';
import {
  alterarAtivoSchema,
  criarAlunoSchema,
  criarProfessorSchema,
  resetarSenhaSchema,
  trocarPropriaSenhaSchema,
  recuperarSenhaSchema
} from './schema';
import { DOMINIO_INTERNO_ALUNO as DOMINIO_LOGIN_INTERNO } from '@/src/core/auth/provider';

export async function listarProfessores(actor: SessionActor | null) {
  exigirPermissao(actor, 'usuario:manage_all');
  return listarDocentes();
}

export async function criarProfessor(actor: SessionActor | null, payload: unknown) {
  const admin = exigirPermissao(actor, 'usuario:manage_all');

  const parsed = criarProfessorSchema.safeParse(payload);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Dados do professor inválidos.');
  }

  const { nome, email } = parsed.data;
  if (await buscarUsuarioPorEmail(email)) {
    throw new ConflictError('Já existe um usuário cadastrado com este e-mail.');
  }

  const senhaTemporaria = gerarSenhaTemporaria(12);
  const authUserId = await criarContaAuth(email, senhaTemporaria);

  let professor;
  try {
    professor = await inserirUsuario({
      authUserId,
      nome,
      email,
      login: null,
      role: 'professor',
      precisaTrocarSenha: true,
    });
  } catch (err) {
    await deletarContaAuth(authUserId);
    throw err;
  }

  await registrarAuditoria({
    atorId: admin.id,
    acao: 'usuario.criar_professor',
    entidade: 'usuarios',
    entidadeId: professor.id,
    metadados: { email },
  });

  return { usuario: professor, senhaTemporaria };
}

export async function criarAluno(actor: SessionActor | null, payload: unknown) {
  const usuario = exigirPermissao(actor, 'usuario:manage_alunos');

  const parsed = criarAlunoSchema.safeParse(payload);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Dados do aluno inválidos.');
  }

  const { nome, login, email, turmaId } = parsed.data;

  if (turmaId) {
    await exigirAcessoDocenteTurma(usuario, turmaId);
  }

  if (email && (await buscarUsuarioPorEmail(email))) {
    throw new ConflictError('Já existe um usuário com este e-mail.');
  }
  if (login && (await buscarUsuarioPorLogin(login))) {
    throw new ConflictError('Já existe um aluno com este login.');
  }

  const emailAuth = email ?? `${login}@${DOMINIO_LOGIN_INTERNO}`;
  const senhaTemporaria = gerarSenhaTemporaria(10);
  const authUserId = await criarContaAuth(emailAuth, senhaTemporaria);

  // O Supabase Auth é externo ao PostgreSQL: a transação no repositório garante atomicidade
  // entre aluno + matrícula no banco, e deletarContaAuth atua como rollback compensatório.
  let aluno;
  try {
    aluno = await inserirAlunoComMatriculaOpcional(
      {
        authUserId,
        nome,
        email: email ?? null,
        login: login ?? null,
        precisaTrocarSenha: true,
      },
      turmaId
    );
  } catch (err) {
    await deletarContaAuth(authUserId);
    throw err;
  }

  await registrarAuditoria({
    atorId: usuario.id,
    acao: 'usuario.criar_aluno',
    entidade: 'usuarios',
    entidadeId: aluno.id,
    metadados: { login: login ?? null, turmaId: turmaId ?? null },
  });

  // Retornada uma única vez na resposta — nunca persistida no banco
  return { usuario: aluno, senhaTemporaria };
}

export async function resetarSenhaUsuario(actor: SessionActor | null, payload: unknown) {
  const solicitante = exigirPermissao(actor, 'usuario:manage_alunos');

  const parsed = resetarSenhaSchema.safeParse(payload);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'ID inválido.');
  }

  const alvo = await buscarUsuarioPorId(parsed.data.usuarioId);
  if (!alvo) {
    throw new NotFoundError('Usuário não encontrado.');
  }

  if (solicitante.role !== 'admin') {
    if (alvo.role !== 'aluno') {
      throw new ForbiddenError('Professores só podem redefinir a senha de alunos.');
    }

    const pertence = await alunoPertenceATurmaDoProfessor(alvo.id, solicitante.id);
    if (!pertence) {
      throw new ForbiddenError('Este aluno não está matriculado em nenhuma de suas turmas.');
    }
  }

  const senhaTemporaria = gerarSenhaTemporaria(10);
  await atualizarSenhaAuth(alvo.authUserId, senhaTemporaria);
  await marcarTrocaSenha(alvo.id, true);

  await registrarAuditoria({
    atorId: solicitante.id,
    acao: 'usuario.reset_senha',
    entidade: 'usuarios',
    entidadeId: alvo.id,
    metadados: { roleAlvo: alvo.role },
  });

  return { usuarioId: alvo.id, senhaTemporaria };
}

export async function trocarPropriaSenha(actor: SessionActor | null, payload: unknown) {
  const usuario = exigirAutenticacao(actor, { permitirTrocaSenhaPendente: true });

  const parsed = trocarPropriaSenhaSchema.safeParse(payload);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Senha inválida.');
  }

  await atualizarSenhaAuth(usuario.authUserId, parsed.data.novaSenha);
  await marcarTrocaSenha(usuario.id, false);

  await registrarAuditoria({
    atorId: usuario.id,
    acao: 'usuario.trocar_propria_senha',
    entidade: 'usuarios',
    entidadeId: usuario.id,
  });

  return { sucesso: true };
}

export async function alterarStatusUsuario(actor: SessionActor | null, payload: unknown) {
  const admin = exigirPermissao(actor, 'usuario:manage_all');

  const parsed = alterarAtivoSchema.safeParse(payload);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Dados inválidos.');
  }

  const { usuarioId, ativo } = parsed.data;
  if (usuarioId === admin.id && !ativo) {
    throw new ValidationError('Não é permitido desativar a própria conta de administrador.');
  }

  const atualizado = await atualizarStatusAtivo(usuarioId, ativo);
  if (!atualizado) {
    throw new NotFoundError('Usuário não encontrado.');
  }

  await registrarAuditoria({
    atorId: admin.id,
    acao: ativo ? 'usuario.reativar' : 'usuario.desativar',
    entidade: 'usuarios',
    entidadeId: atualizado.id,
  });

  return atualizado;
}

const MENSAGEM_RECUPERACAO_GENERICA =
  'Se o e-mail estiver cadastrado e ativo, enviaremos as instruções de recuperação.';

export async function solicitarRecuperacaoSenha(payload: unknown, appBaseUrl: string) {
  const parsed = recuperarSenhaSchema.safeParse(payload);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'E-mail inválido.');
  }

  const usuario = await buscarUsuarioPorEmail(parsed.data.email);

  // Anti-enumeração: retorna sucesso genérico se não existir, estiver inativo ou for aluno
  // (alunos têm redefinição gerenciada por professor/admin, sem fluxo de e-mail próprio).
  if (!usuario || !usuario.ativo || usuario.role === 'aluno' || !usuario.email || usuario.deletedAt) {
    return { message: MENSAGEM_RECUPERACAO_GENERICA };
  }

  const baseLimpa = appBaseUrl.replace(/\/+$/, '');
  const linkRecuperacao = await gerarLinkRecuperacaoSenha(
    usuario.email,
    `${baseLimpa}/redefinir-senha`
  );

  const mensagem = montarEmailRecuperacaoSenha({
    to: usuario.email,
    nome: usuario.nome,
    linkRecuperacao,
  });

  await enviarEmail(mensagem);

  await registrarAuditoria({
    atorId: usuario.id,
    acao: 'usuario.solicitar_recuperacao_senha',
    entidade: 'usuarios',
    entidadeId: usuario.id,
    metadados: {},
  });

  return { message: MENSAGEM_RECUPERACAO_GENERICA };
}