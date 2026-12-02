import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  obterNomeBanco,
  parsePgBigInt,
  resolveDbProvider,
  resolvePgSsl,
} from '../server/db.js';
import { MysqlFinanceRepository } from '../server/mysqlRepository.js';
import { PostgresFinanceRepository } from '../server/postgresRepository.js';
import { getRepositoryClass } from '../server/repositoryFactory.js';

function getClassMethodNames(Cls) {
  return Object.getOwnPropertyNames(Cls.prototype)
    .filter((name) => name !== 'constructor' && typeof Cls.prototype[name] === 'function')
    .sort();
}

describe('Backend Híbrido (MySQL + PostgreSQL/Supabase)', () => {
  it('seleciona corretamente o provedor de banco a partir de DB_PROVIDER', () => {
    expect(resolveDbProvider({})).toBe('mysql');
    expect(resolveDbProvider({ DB_PROVIDER: '' })).toBe('mysql');
    expect(resolveDbProvider({ DB_PROVIDER: 'mysql' })).toBe('mysql');
    expect(resolveDbProvider({ DB_PROVIDER: 'MYSQL' })).toBe('mysql');
    expect(resolveDbProvider({ DB_PROVIDER: 'postgres' })).toBe('postgres');
    expect(resolveDbProvider({ DB_PROVIDER: 'postgresql' })).toBe('postgres');
    expect(resolveDbProvider({ DB_PROVIDER: 'supabase' })).toBe('postgres');
    expect(resolveDbProvider({ DB_PROVIDER: '  Supabase ' })).toBe('postgres');
    expect(() => resolveDbProvider({ DB_PROVIDER: 'oracle' })).toThrow(/DB_PROVIDER inválido/);
  });

  it('resolve SSL automaticamente para hosts remotos (Supabase) e desativa em localhost', () => {
    expect(resolvePgSsl({ PGHOST: 'localhost' })).toBe(false);
    expect(resolvePgSsl({ PGHOST: '127.0.0.1' })).toBe(false);
    expect(resolvePgSsl({ DATABASE_URL: 'postgresql://postgres:123@localhost:5432/postgres' })).toBe(false);
    expect(
      resolvePgSsl({ DATABASE_URL: 'postgresql://postgres.abc:123@aws-0-sa-east-1.pooler.supabase.com:5432/postgres' }),
    ).toEqual({ rejectUnauthorized: false });
    expect(resolvePgSsl({ PGHOST: 'localhost', DB_SSL: 'true' })).toEqual({ rejectUnauthorized: false });
    expect(
      resolvePgSsl({
        DATABASE_URL: 'postgresql://postgres:123@db.supabase.co:5432/postgres',
        DB_SSL: 'false',
      }),
    ).toBe(false);
  });

  it('resolve corretamente o nome do banco para MySQL e PostgreSQL', () => {
    expect(obterNomeBanco({ DB_PROVIDER: 'mysql' })).toBe('finanze');
    expect(obterNomeBanco({ DB_PROVIDER: 'mysql', MYSQL_DATABASE: 'meu_finanze' })).toBe('meu_finanze');
    expect(obterNomeBanco({ DB_PROVIDER: 'postgres' })).toBe('postgres');
    expect(obterNomeBanco({ DB_PROVIDER: 'postgres', PGDATABASE: 'finanze_prod' })).toBe('finanze_prod');
    expect(
      obterNomeBanco({
        DB_PROVIDER: 'postgres',
        DATABASE_URL: 'postgresql://postgres:secret@aws-0-sa-east-1.pooler.supabase.com:5432/finanze_supa',
      }),
    ).toBe('finanze_supa');
  });

  it('converte BIGINT do PostgreSQL (OID 20) para Number inteiro e nunca string', () => {
    expect(parsePgBigInt('0')).toBe(0);
    expect(parsePgBigInt('123456')).toBe(123456);
    expect(parsePgBigInt('-987650')).toBe(-987650);
    expect(parsePgBigInt('1735689600000')).toBe(1735689600000);
    expect(typeof parsePgBigInt('123456')).toBe('number');
    expect(parsePgBigInt(null)).toBeNull();
    expect(parsePgBigInt(undefined)).toBeNull();
  });

  it('mantém paridade total de interface entre MysqlFinanceRepository e PostgresFinanceRepository', () => {
    const mysqlMethods = getClassMethodNames(MysqlFinanceRepository);
    const pgMethods = getClassMethodNames(PostgresFinanceRepository);

    expect(pgMethods).toEqual(mysqlMethods);
    expect(typeof MysqlFinanceRepository.create).toBe('function');
    expect(typeof PostgresFinanceRepository.create).toBe('function');
    expect(getRepositoryClass('mysql')).toBe(MysqlFinanceRepository);
    expect(getRepositoryClass('postgres')).toBe(PostgresFinanceRepository);
  });

  it('schema.postgres.sql contém todas as tabelas em dialeto PostgreSQL válido', () => {
    const sql = fs.readFileSync(path.resolve('server/schema.postgres.sql'), 'utf8');
    const tabelasEsperadas = [
      'users',
      'categories',
      'transactions',
      'investments',
      'investment_value_entries',
      'goals',
      'goal_contributions',
      'default_category_budgets',
      'budgets',
      'category_budgets',
      'opening_balances',
      'settings',
    ];
    for (const tabela of tabelasEsperadas) {
      expect(sql).toContain(`CREATE TABLE IF NOT EXISTS ${tabela}`);
    }
    expect(sql).toContain("TEXT NOT NULL CHECK (type IN ('income', 'expense'))");
    expect(sql).toContain('SMALLINT NOT NULL DEFAULT 0');
    expect(sql).toContain('BIGSERIAL UNIQUE');
    expect(sql).not.toMatch(/\bTINYINT\b|\bAUTO_INCREMENT\b|\bENUM\s*\(/i);
  });
});
