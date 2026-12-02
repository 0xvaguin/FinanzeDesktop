import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { garantirSchema, obterNomeBanco, obterProvedorBanco, pool, testarConexao } from './db.js';
import { createAuthService } from './authController.js';
import { createFinanceRepository } from './repositoryFactory.js';
import { RepositoryError } from '../src/data/repository.js';

const ALLOWED_REPO_METHODS = new Set([
  'listAccountSuggestions',
  'listCategories',
  'createCategory',
  'updateCategory',
  'setCategoryArchived',
  'listTransactions',
  'listAllTransactions',
  'createTransaction',
  'createTransactions',
  'updateTransaction',
  'deleteTransaction',
  'restoreTransaction',
  'listInvestments',
  'listInvestmentValueEntries',
  'createInvestment',
  'updateInvestment',
  'setInvestmentArchived',
  'deleteInvestment',
  'listGoals',
  'createGoal',
  'updateGoal',
  'setGoalArchived',
  'deleteGoal',
  'listGoalContributions',
  'addGoalContribution',
  'deleteGoalContribution',
  'getDefaultBudget',
  'getBudget',
  'setDefaultBudget',
  'setBudget',
  'clearMonthlyBudgetOverride',
  'getSettings',
  'updateSettings',
  'getOpeningBalance',
  'setOpeningBalance',
  'getLastBackupAt',
  'setLastBackupAt',
  'exportAll',
  'replaceAll',
  'clearAllData',
]);

function criarOpcoesCors(corsOriginEnv = process.env.CORS_ORIGIN) {
  const raw = String(corsOriginEnv ?? '').trim();
  if (!raw) return undefined;
  const permitidas = raw
    .split(',')
    .map((item) => item.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  if (permitidas.length === 0) return undefined;
  return {
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      const normalizada = origin.replace(/\/+$/, '');
      if (permitidas.includes(normalizada)) return callback(null, true);
      return callback(new Error(`Origem não permitida pelo CORS: ${origin}`));
    },
  };
}

export function criarApp(dbPool = pool, deps = {}) {
  const app = express();
  const provider = deps.provider ?? obterProvedorBanco();
  const rotuloBanco = provider === 'postgres' ? 'PostgreSQL (Supabase)' : 'MySQL';
  const auth = createAuthService(dbPool, { ...deps, provider });

  const corsOpts = criarOpcoesCors(deps.corsOrigin ?? process.env.CORS_ORIGIN);
  app.use(corsOpts ? cors(corsOpts) : cors());
  app.use(express.json({ limit: '10mb' }));

  function extrairToken(req) {
    const header = req.headers.authorization || '';
    if (header.startsWith('Bearer ')) return header.slice(7).trim();
    return null;
  }

  function exigirAutenticacao(req, res, next) {
    const token = extrairToken(req);
    const userId = auth.verifyToken(token);
    if (!userId) {
      return res.status(401).json({ ok: false, code: 'unauthorized', mensagem: 'Sessão inválida ou expirada. Faça login novamente.' });
    }
    req.userId = userId;
    next();
  }

  async function responderStatus(_req, res) {
    try {
      await testarConexao(dbPool, provider);
      const nomeBanco = obterNomeBanco();
      res.json({
        ok: true,
        status: 'ok',
        provider,
        database: nomeBanco,
        banco: nomeBanco,
        mensagem: `API do Finanze operando e conectada ao ${rotuloBanco}`,
        timestamp: new Date().toISOString(),
      });
    } catch (erro) {
      res.status(503).json({
        ok: false,
        status: 'erro',
        provider,
        mensagem: `Falha ao conectar no ${rotuloBanco}`,
        detalhes: erro.message,
      });
    }
  }

  // 1. Status / Health da API e teste de conexão com o banco ativo
  app.get('/api/status', responderStatus);
  app.get('/health', responderStatus);

  // 2. Autenticação de Contas (Email + Senha + PIN)
  app.post('/api/auth/register', async (req, res) => {
    try {
      await garantirSchema(dbPool, provider);
      const resultado = await auth.register(req.body);
      res.status(resultado.ok ? 201 : 400).json(resultado);
    } catch (erro) {
      res.status(500).json({ ok: false, message: erro.message });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      await garantirSchema(dbPool, provider);
      const resultado = await auth.login(req.body);
      res.status(resultado.ok ? 200 : 401).json(resultado);
    } catch (erro) {
      res.status(500).json({ ok: false, message: erro.message });
    }
  });

  app.get('/api/auth/me', exigirAutenticacao, async (req, res) => {
    try {
      const profile = await auth.getProfile(req.userId);
      if (!profile) return res.status(404).json({ ok: false, message: 'Conta não encontrada.' });
      res.json({ ok: true, profile });
    } catch (erro) {
      res.status(500).json({ ok: false, message: erro.message });
    }
  });

  app.post('/api/auth/verify-pin', exigirAutenticacao, async (req, res) => {
    try {
      const resultado = await auth.verifyPin(req.userId, req.body?.pin);
      res.json(resultado);
    } catch (erro) {
      res.status(500).json({ ok: false, message: erro.message });
    }
  });

  app.post('/api/auth/change-pin', exigirAutenticacao, async (req, res) => {
    try {
      const resultado = await auth.changePin(req.userId, req.body?.currentPin, req.body?.newPin);
      res.json(resultado);
    } catch (erro) {
      res.status(500).json({ ok: false, message: erro.message });
    }
  });

  app.post('/api/auth/reset-pin', exigirAutenticacao, async (req, res) => {
    try {
      const resultado = await auth.resetPinWithPassword(req.userId, req.body?.password, req.body?.newPin);
      res.json(resultado);
    } catch (erro) {
      res.status(500).json({ ok: false, message: erro.message });
    }
  });

  app.post('/api/auth/change-password', exigirAutenticacao, async (req, res) => {
    try {
      const resultado = await auth.changePassword(req.userId, req.body?.currentPassword, req.body?.newPassword);
      res.json(resultado);
    } catch (erro) {
      res.status(500).json({ ok: false, message: erro.message });
    }
  });

  app.post('/api/auth/biometric', exigirAutenticacao, async (req, res) => {
    try {
      const resultado = await auth.setBiometricEnabled(req.userId, Boolean(req.body?.enabled));
      res.json(resultado);
    } catch (erro) {
      res.status(500).json({ ok: false, message: erro.message });
    }
  });

  // 3. Execução Online-First do Repositório Financeiro isolado por usuário
  app.post('/api/repo/:method', exigirAutenticacao, async (req, res) => {
    const { method } = req.params;
    if (!ALLOWED_REPO_METHODS.has(method)) {
      return res.status(400).json({ ok: false, code: 'validation', message: `Operação inválida: ${method}` });
    }
    try {
      const repo = await createFinanceRepository(dbPool, req.userId, { ...deps, provider });
      const args = Array.isArray(req.body?.args) ? req.body.args : [];
      const result = await repo[method](...args);
      res.json({ ok: true, result: result ?? null });
    } catch (erro) {
      if (erro instanceof RepositoryError) {
        return res.status(400).json({
          ok: false,
          code: erro.code,
          message: erro.message,
          fieldErrors: erro.fieldErrors,
        });
      }
      res.status(500).json({ ok: false, code: 'storage', message: erro.message || `Erro interno no ${rotuloBanco}.` });
    }
  });

  // 4. Rotas REST de Sincronização e Lançamentos (autenticadas pelo usuário)
  app.get('/api/sync', exigirAutenticacao, async (req, res) => {
    try {
      const repo = await createFinanceRepository(dbPool, req.userId, { ...deps, provider });
      const data = await repo.exportAll();
      res.json({ ok: true, data: { schemaVersion: 4, exportedAt: new Date().toISOString(), ...data } });
    } catch (erro) {
      res.status(500).json({ ok: false, mensagem: erro.message });
    }
  });

  app.post('/api/sync', exigirAutenticacao, async (req, res) => {
    try {
      const repo = await createFinanceRepository(dbPool, req.userId, { ...deps, provider });
      await repo.replaceAll(req.body);
      res.json({ ok: true, mensagem: `Dados sincronizados com o ${rotuloBanco} com sucesso!` });
    } catch (erro) {
      res.status(500).json({ ok: false, mensagem: erro.message });
    }
  });

  app.get('/api/transactions', exigirAutenticacao, async (req, res) => {
    try {
      const repo = await createFinanceRepository(dbPool, req.userId, { ...deps, provider });
      const data = req.query.month ? await repo.listTransactions(String(req.query.month)) : await repo.listAllTransactions();
      res.json({ ok: true, data });
    } catch (erro) {
      res.status(500).json({ ok: false, mensagem: erro.message });
    }
  });

  return app;
}

export const app = criarApp();

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const PORTA = Number(process.env.PORT) || 3001;
  const provider = obterProvedorBanco();
  const rotuloBanco = provider === 'postgres' ? 'PostgreSQL (Supabase)' : 'MySQL';
  garantirSchema(pool, provider)
    .then(() => {
      app.listen(PORTA, '0.0.0.0', () => {
        console.log(`API do Finanze rodando em http://0.0.0.0:${PORTA} — Banco ${rotuloBanco}: ${obterNomeBanco()}`);
      });
    })
    .catch((erro) => {
      console.error(`Falha ao inicializar o schema ${rotuloBanco}:`, erro.message);
      process.exit(1);
    });
}
