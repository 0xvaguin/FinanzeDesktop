import { garantirSchema, obterNomeBanco, obterProvedorBanco, pool } from '../db.js';

async function inicializarBanco() {
  const provider = obterProvedorBanco();
  const rotulo = provider === 'postgres' ? 'PostgreSQL' : 'MySQL';
  console.log(`Conectando ao ${rotulo} para inicializar o schema...`);
  await garantirSchema(pool, provider);
  await pool.end();
  console.log(`Banco de dados '${obterNomeBanco()}' (${rotulo}) e tabelas do Finanze inicializados com sucesso!`);
}

inicializarBanco().catch((erro) => {
  console.error('Erro ao inicializar o banco de dados:', erro.message);
  process.exit(1);
});
