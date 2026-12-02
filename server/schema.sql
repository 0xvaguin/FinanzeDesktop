-- Criação do banco de dados (se não existir)
CREATE DATABASE IF NOT EXISTS finanze CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE finanze;

-- Tabela de Usuários (Autenticação Email + Senha + PIN por conta)
CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(191) NOT NULL UNIQUE,
  password_hash VARCHAR(128) NOT NULL,
  password_salt VARCHAR(64) NOT NULL,
  pin_hash VARCHAR(128) NOT NULL,
  pin_salt VARCHAR(64) NOT NULL,
  biometric_enabled TINYINT(1) NOT NULL DEFAULT 0,
  failed_attempts INT NOT NULL DEFAULT 0,
  locked_until BIGINT NULL,
  created_at VARCHAR(40) NOT NULL
);

-- Tabela de Categorias
CREATE TABLE IF NOT EXISTS categories (
  id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  name VARCHAR(100) NOT NULL,
  type ENUM('income', 'expense') NOT NULL,
  icon_key VARCHAR(50) NOT NULL DEFAULT 'tag',
  color VARCHAR(30) NOT NULL,
  exclude_from_budget TINYINT(1) NOT NULL DEFAULT 0,
  is_default TINYINT(1) NOT NULL DEFAULT 0,
  is_archived TINYINT(1) NOT NULL DEFAULT 0,
  created_at VARCHAR(40) NOT NULL,
  sort_order BIGINT UNSIGNED NOT NULL AUTO_INCREMENT UNIQUE,
  PRIMARY KEY (user_id, id),
  INDEX idx_categories_user (user_id)
);

-- Tabela de Lançamentos
CREATE TABLE IF NOT EXISTS transactions (
  id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  type ENUM('income', 'expense') NOT NULL,
  amount_cents BIGINT NOT NULL,
  date VARCHAR(10) NOT NULL,
  occurred_at VARCHAR(40) NOT NULL,
  category_id VARCHAR(64) NOT NULL,
  account_label VARCHAR(100) NOT NULL,
  description VARCHAR(255) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NULL,
  deleted_at VARCHAR(40) NULL,
  PRIMARY KEY (user_id, id),
  INDEX idx_trans_user_date (user_id, date),
  INDEX idx_trans_user_cat (user_id, category_id),
  INDEX idx_trans_user_deleted (user_id, deleted_at)
);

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
  is_archived TINYINT(1) NOT NULL DEFAULT 0,
  created_at VARCHAR(40) NOT NULL,
  PRIMARY KEY (user_id, id),
  INDEX idx_inv_user (user_id)
);

-- Histórico de Valores de Mercado dos Ativos
CREATE TABLE IF NOT EXISTS investment_value_entries (
  id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  investment_id VARCHAR(64) NOT NULL,
  market_value_cents BIGINT NOT NULL,
  recorded_at VARCHAR(10) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  PRIMARY KEY (user_id, id),
  INDEX idx_entries_inv (user_id, investment_id)
);

-- Tabela de Metas
CREATE TABLE IF NOT EXISTS goals (
  id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  name VARCHAR(100) NOT NULL,
  target_cents BIGINT NOT NULL,
  target_date VARCHAR(10) NULL,
  note TEXT NULL,
  is_archived TINYINT(1) NOT NULL DEFAULT 0,
  created_at VARCHAR(40) NOT NULL,
  PRIMARY KEY (user_id, id),
  INDEX idx_goals_user (user_id)
);

-- Tabela de Aportes/Retiradas de Metas
CREATE TABLE IF NOT EXISTS goal_contributions (
  id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  goal_id VARCHAR(64) NOT NULL,
  amount_cents BIGINT NOT NULL,
  date VARCHAR(10) NOT NULL,
  note VARCHAR(255) NULL,
  created_at VARCHAR(40) NOT NULL,
  PRIMARY KEY (user_id, id),
  INDEX idx_contrib_goal (user_id, goal_id)
);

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
  UNIQUE KEY uk_budgets_user_month (user_id, month_key)
);

CREATE TABLE IF NOT EXISTS category_budgets (
  user_id VARCHAR(64) NOT NULL,
  budget_id VARCHAR(64) NOT NULL,
  category_id VARCHAR(64) NOT NULL,
  amount_cents BIGINT NOT NULL,
  PRIMARY KEY (user_id, budget_id, category_id),
  INDEX idx_cat_budgets_budget (user_id, budget_id)
);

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
