/** Compatibilidade de importação/exportação para backups anteriores à remoção de contas. */
export const ACCOUNT_TYPES = ['checking', 'cash', 'wallet', 'credit_card', 'other'];
export const ACCOUNT_TYPE_LABELS = {
    checking: 'Conta corrente', cash: 'Dinheiro', wallet: 'Carteira digital', credit_card: 'Cartão de crédito', other: 'Outra',
};
export const INVESTMENT_TYPES = ['cdb', 'tesouro', 'acoes', 'etf', 'fundo', 'renda_fixa', 'outro'];
export const INVESTMENT_TYPE_LABELS = {
    cdb: 'CDB',
    tesouro: 'Tesouro Direto',
    acoes: 'Ações',
    etf: 'ETF',
    fundo: 'Fundo',
    renda_fixa: 'Renda fixa',
    outro: 'Outro',
};
export const DEFAULT_SETTINGS = { theme: 'dark', currency: 'BRL' };
