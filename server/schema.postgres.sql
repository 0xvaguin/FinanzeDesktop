-- Schema PostgreSQL / Supabase equivalente 1:1 ao schema.sql (MySQL)

-- Tabela de Usuários (Autenticação Email + Senha + PIN por conta)
CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(191) NOT NULL UNIQUE,
  password_hash VARCHAR(128) NOT NULL,
  password_salt VARCHAR(64) NOT NULL,
  pin_hash VARCHAR(128) NOT NULL,
  pin_salt VARCHAR(64) NOT NULL,
  biometric_enabled SMALLINT NOT NULL DEFAULT 0,
  failed_attempts INT NOT NULL DEFAULT 0,
  locked_until BIGINT NULL,
  created_at VARCHAR(40) NOT NULL
);

-- Tabela de Categorias
CREATE TABLE IF NOT EXISTS categories (
  id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  name VARCHAR(100) NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
  icon_key VARCHAR(50) NOT NULL DEFAULT 'tag',
  color VARCHAR(30) NOT NULL,
  exclude_from_budget SMALLINT NOT NULL DEFAULT 0,
  is_default SMALLINT NOT NULL DEFAULT 0,
  is_archived SMALLINT NOT NULL DEFAULT 0,
  created_at VARCHAR(40) NOT NULL,
  sort_order BIGSERIAL UNIQUE,
  PRIMARY KEY (user_id, id)
);
CREATE INDEX IF NOT EXISTS idx_categories_user ON categories (user_id);

-- Tabela de Lançamentos
CREATE TABLE IF NOT EXISTS transactions (
  id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
  amount_cents BIGINT NOT NULL,
  date VARCHAR(10) NOT NULL,
  occurred_at VARCHAR(40) NOT NULL,
  category_id VARCHAR(64) NOT NULL,
  account_label VARCHAR(100) NOT NULL,
  description VARCHAR(255) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NULL,
  deleted_at VARCHAR(40) NULL,
  PRIMARY KEY (user_id, id)
);
CREATE INDEX IF NOT EXISTS idx_trans_user_date ON transactions (user_id, date);
CREATE INDEX IF NOT EXISTS idx_trans_user_cat ON transactions (user_id, category_id);
CREATE INDEX IF NOT EXISTS idx_trans_user_deleted ON transactions (user_id, deleted_at);

-- Tabela de Ativos de Investimento
CREATE TABLE IF NOT EXISTS investments (
  id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  name VARCHAR(100) NOT NULL,
  type VARCHAR(50) NOT NULL,
  ticker VARCHAR(20) NULL,
  quantity_scaled BIGINT NULL,
  quantity_scale INT NOT NULL DEFAULT 0,
  average_price_cents BIGINT NULL,
  invested_cents BIGINT NOT NULL,
  market_value_cents BIGINT NOT NULL,
  market_value_updated_at VARCHAR(30) NOT NULL,
  purchase_date VARCHAR(10) NOT NULL,
  note TEXT NULL,
  quote_status VARCHAR(20) NOT NULL DEFAULT 'manual',
  is_archived SMALLINT NOT NULL DEFAULT 0,
  created_at VARCHAR(40) NOT NULL,
  PRIMARY KEY (user_id, id)
);
CREATE INDEX IF NOT EXISTS idx_inv_user ON investments (user_id);

-- Histórico de Valores de Mercado dos Ativos
CREATE TABLE IF NOT EXISTS investment_value_entries (
  id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  investment_id VARCHAR(64) NOT NULL,
  market_value_cents BIGINT NOT NULL,
  recorded_at VARCHAR(10) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  PRIMARY KEY (user_id, id)
);
CREATE INDEX IF NOT EXISTS idx_entries_inv ON investment_value_entries (user_id, investment_id);

-- Tabela de Metas
CREATE TABLE IF NOT EXISTS goals (
  id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  name VARCHAR(100) NOT NULL,
  target_cents BIGINT NOT NULL,
  target_date VARCHAR(10) NULL,
  note TEXT NULL,
  is_archived SMALLINT NOT NULL DEFAULT 0,
  created_at VARCHAR(40) NOT NULL,
  PRIMARY KEY (user_id, id)
);
CREATE INDEX IF NOT EXISTS idx_goals_user ON goals (user_id);

-- Tabela de Aportes/Retiradas de Metas
CREATE TABLE IF NOT EXISTS goal_contributions (
  id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  goal_id VARCHAR(64) NOT NULL,
  amount_cents BIGINT NOT NULL,
  date VARCHAR(10) NOT NULL,
  note VARCHAR(255) NULL,
  created_at VARCHAR(40) NOT NULL,
  PRIMARY KEY (user_id, id)
);
CREATE INDEX IF NOT EXISTS idx_contrib_goal ON goal_contributions (user_id, goal_id);

-- Orçamentos Gerais Padrão por Categoria
CREATE TABLE IF NOT EXISTS default_category_budgets (
  user_id VARCHAR(64) NOT NULL,
  category_id VARCHAR(64) NOT NULL,
  amount_cents BIGINT NOT NULL,
  PRIMARY KEY (user_id, category_id)
);

-- Orçamentos Mensais Ajustados
CREATE TABLE IF NOT EXISTS budgets (
  id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  month_key VARCHAR(10) NOT NULL,
  total_cents BIGINT NOT NULL,
  PRIMARY KEY (user_id, id),
  CONSTRAINT uk_budgets_user_month UNIQUE (user_id, month_key)
);

CREATE TABLE IF NOT EXISTS category_budgets (
  user_id VARCHAR(64) NOT NULL,
  budget_id VARCHAR(64) NOT NULL,
  category_id VARCHAR(64) NOT NULL,
  amount_cents BIGINT NOT NULL,
  PRIMARY KEY (user_id, budget_id, category_id)
);
CREATE INDEX IF NOT EXISTS idx_cat_budgets_budget ON category_budgets (user_id, budget_id);

-- Saldo Inicial Global Consolidado (compatibilidade)
CREATE TABLE IF NOT EXISTS opening_balances (
  user_id VARCHAR(64) PRIMARY KEY,
  amount_cents BIGINT NOT NULL,
  effective_date VARCHAR(10) NOT NULL
);

-- Configurações Gerais do Usuário
CREATE TABLE IF NOT EXISTS settings (
  user_id VARCHAR(64) NOT NULL,
  setting_key VARCHAR(50) NOT NULL,
  setting_value TEXT NOT NULL,
  PRIMARY KEY (user_id, setting_key)
);
