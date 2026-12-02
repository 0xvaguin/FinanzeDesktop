import { obterProvedorBanco } from './db.js';
import { MysqlFinanceRepository } from './mysqlRepository.js';
import { PostgresFinanceRepository } from './postgresRepository.js';

export function getRepositoryClass(provider = obterProvedorBanco()) {
  return provider === 'postgres' ? PostgresFinanceRepository : MysqlFinanceRepository;
}

export function createFinanceRepository(dbPool, userId, deps = {}) {
  const provider = deps.provider ?? obterProvedorBanco();
  const RepoClass = getRepositoryClass(provider);
  return RepoClass.create(dbPool, userId, deps);
}
