import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mysql from 'mysql2/promise';
import pg from 'pg';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '.env') });

/**
 * Converte colunas BIGINT (OID 20) do PostgreSQL para inteiro JS (nunca string).
 */
export function parsePgBigInt(val) {
  return val === null || val === undefined ? null : Number(val);
}

pg.types.setTypeParser(20, parsePgBigInt);

export function resolveDbProvider(env = process.env) {
  const raw = String(env.DB_PROVIDER ?? 'mysql').trim().toLowerCase();
  if (!raw || raw === 'mysql') return 'mysql';
  if (raw === 'postgres' || raw === 'postgresql' || raw === 'supabase') return 'postgres';
  throw new Error(`DB_PROVIDER inválido: "${env.DB_PROVIDER}". Use "mysql" ou "postgres".`);
}

export function obterProvedorBanco(env = process.env) {
  return resolveDbProvider(env);
}

export function resolvePgSsl(env = process.env) {
  const flag = String(env.DB_SSL ?? '').trim().toLowerCase();
  if (flag === 'true' || flag === '1') return { rejectUnauthorized: false };
  if (flag === 'false' || flag === '0') return false;

  let host = env.PGHOST || 'localhost';
  if (env.DATABASE_URL) {
    try {
      host = new URL(env.DATABASE_URL).hostname || host;
    } catch {
      // mantém host padrão
    }
  }
  const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '::1';
  return isLocal ? false : { rejectUnauthorized: false };
}

export function obterNomeBanco(env = process.env) {
  const provider = resolveDbProvider(env);
  const fallback = provider === 'postgres' ? 'postgres' : 'finanze';
  if (env.DATABASE_URL) {
    try {
      return new URL(env.DATABASE_URL).pathname.replace(/^\//, '') || fallback;
    } catch {
      return fallback;
    }
  }
  if (provider === 'postgres') {
    return env.PGDATABASE || fallback;
  }
  return env.MYSQL_DATABASE || fallback;
}

function criarConfiguracaoMysql(incluirDatabase = true, env = process.env) {
  if (env.DATABASE_URL) {
    return {
      uri: env.DATABASE_URL,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      supportBigNumbers: true,
      bigNumberStrings: false,
    };
  }

  return {
    host: env.MYSQL_HOST || 'localhost',
    port: Number(env.MYSQL_PORT) || 3306,
    user: env.MYSQL_USER || 'root',
    password: env.MYSQL_PASSWORD || '',
    ...(incluirDatabase ? { database: obterNomeBanco(env) } : {}),
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    supportBigNumbers: true,
    bigNumberStrings: false,
  };
}

function criarConfiguracaoPostgres(env = process.env) {
  const ssl = resolvePgSsl(env);
  if (env.DATABASE_URL) {
    return {
      connectionString: env.DATABASE_URL,
      max: 10,
      ssl,
    };
  }
  return {
    host: env.PGHOST || 'localhost',
    port: Number(env.PGPORT) || 5432,
    user: env.PGUSER || 'postgres',
    password: env.PGPASSWORD || '',
    database: obterNomeBanco(env),
    max: 10,
    ssl,
  };
}

export function createPoolForProvider(provider = obterProvedorBanco(), env = process.env) {
  if (provider === 'postgres') {
    return new pg.Pool(criarConfiguracaoPostgres(env));
  }
  return mysql.createPool(criarConfiguracaoMysql(true, env));
}

export const pool = createPoolForProvider();

function extrairComandosSql(caminhoArquivo) {
  const conteudoSql = fs.readFileSync(caminhoArquivo, 'utf8');
  return conteudoSql
    .split(/;\s*[\r\n]+/)
    .map((c) =>
      c
        .split(/\r?\n/)
        .filter((linha) => !linha.trim().startsWith('--'))
        .join('\n')
        .trim(),
    )
    .filter((c) => c.length > 0 && !/^CREATE DATABASE|^USE\s/i.test(c));
}

async function garantirColunaMysql(conexao, nomeBanco, tabela, coluna, definicao) {
  const [rows] = await conexao.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [nomeBanco, tabela, coluna],
  );
  if (rows.length === 0) {
    await conexao.query(`ALTER TABLE \`${tabela}\` ADD COLUMN \`${coluna}\` ${definicao}`);
  }
}

let promessaSchema = null;

async function executarSchemaMysql() {
  const nomeBanco = obterNomeBanco();
  const conexao = await mysql.createConnection(criarConfiguracaoMysql(false));
  try {
    await conexao.query(
      `CREATE DATABASE IF NOT EXISTS \`${nomeBanco}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
    );
    await conexao.query(`USE \`${nomeBanco}\``);

    const comandos = extrairComandosSql(path.join(__dirname, 'schema.sql'));
    for (const comando of comandos) {
      await conexao.query(comando);
    }

    // Migração segura caso o banco já tivesse tabelas do schema legado
    await garantirColunaMysql(conexao, nomeBanco, 'users', 'email', "VARCHAR(191) NOT NULL DEFAULT ''");
    await garantirColunaMysql(conexao, nomeBanco, 'users', 'password_hash', "VARCHAR(128) NOT NULL DEFAULT ''");
    await garantirColunaMysql(conexao, nomeBanco, 'users', 'password_salt', "VARCHAR(64) NOT NULL DEFAULT ''");
    await garantirColunaMysql(conexao, nomeBanco, 'users', 'pin_salt', "VARCHAR(64) NOT NULL DEFAULT ''");
    await garantirColunaMysql(conexao, nomeBanco, 'users', 'biometric_enabled', 'TINYINT(1) NOT NULL DEFAULT 0');
    await garantirColunaMysql(conexao, nomeBanco, 'users', 'failed_attempts', 'INT NOT NULL DEFAULT 0');
    await garantirColunaMysql(conexao, nomeBanco, 'users', 'locked_until', 'BIGINT NULL');
    await garantirColunaMysql(conexao, nomeBanco, 'categories', 'icon_key', "VARCHAR(50) NOT NULL DEFAULT 'tag'");
    await garantirColunaMysql(
      conexao,
      nomeBanco,
      'categories',
      'sort_order',
      'BIGINT UNSIGNED NOT NULL AUTO_INCREMENT UNIQUE',
    );
    await garantirColunaMysql(conexao, nomeBanco, 'transactions', 'occurred_at', "VARCHAR(40) NOT NULL DEFAULT ''");
    await garantirColunaMysql(conexao, nomeBanco, 'transactions', 'account_label', "VARCHAR(100) NOT NULL DEFAULT 'Conta'");
    await garantirColunaMysql(conexao, nomeBanco, 'transactions', 'updated_at', 'VARCHAR(40) NULL');
  } finally {
    await conexao.end();
  }
}

async function executarSchemaPostgres(dbPool = pool) {
  const comandos = extrairComandosSql(path.join(__dirname, 'schema.postgres.sql'));
  const client = await dbPool.connect();
  try {
    for (const comando of comandos) {
      await client.query(comando);
    }
  } finally {
    client.release();
  }
}

/**
 * Garante o schema do provedor ativo (`mysql` ou `postgres`).
 */
export async function garantirSchema(dbPool = pool, provider = obterProvedorBanco()) {
  if (!promessaSchema) {
    promessaSchema = (provider === 'postgres' ? executarSchemaPostgres(dbPool) : executarSchemaMysql()).catch((erro) => {
      promessaSchema = null;
      throw erro;
    });
  }
  return promessaSchema;
}

/** Alias de compatibilidade com scripts e testes legados. */
export const garantirSchemaMySQL = garantirSchema;

export async function testarConexao(dbPool = pool, provider = obterProvedorBanco()) {
  await garantirSchema(dbPool, provider);
  if (provider === 'postgres') {
    await dbPool.query('SELECT 1');
    return true;
  }
  const conexao = await dbPool.getConnection();
  try {
    await conexao.ping();
    return true;
  } finally {
    conexao.release();
  }
}
