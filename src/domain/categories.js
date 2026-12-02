const c = (id, name, type, iconKey, color, excludeFromBudget = false) => ({ id, name, type, iconKey, color, excludeFromBudget, isDefault: true, isArchived: false });
/** Categorias de fabrica. Os ids sao estaveis (dados e backups antigos usam estes ids). */
export const DEFAULT_CATEGORIES = [
    c('moradia', 'Moradia', 'expense', 'home', '#7C8CF8'),
    c('alimentacao', 'Alimentação', 'expense', 'utensils', '#F2A65A'),
    c('transporte', 'Transporte', 'expense', 'car', '#5AB2F2'),
    c('saude', 'Saúde', 'expense', 'heart-pulse', '#F27C8C'),
    c('educacao', 'Educação', 'expense', 'graduation-cap', '#B08CF2'),
    c('lazer', 'Lazer', 'expense', 'party-popper', '#F2D35A'),
    c('assinaturas', 'Assinaturas', 'expense', 'repeat', '#8CD3F2'),
    c('investimentos', 'Investimentos', 'expense', 'trending-up', '#5AF2B0', true),
    c('outros', 'Outros', 'expense', 'circle-ellipsis', '#9AA5B1'),
    c('salario', 'Salário', 'income', 'briefcase', '#5AF2B0'),
    c('rendimentos', 'Rendimentos', 'income', 'piggy-bank', '#7CF2C8'),
    c('reembolsos', 'Reembolsos', 'income', 'undo-2', '#8CD3F2'),
    c('outras_receitas', 'Outros', 'income', 'circle-ellipsis', '#9AA5B1'),
];
/** Paleta oferecida ao criar/editar categorias. */
export const CATEGORY_COLORS = [
    '#7C8CF8', '#F2A65A', '#5AB2F2', '#F27C8C', '#B08CF2', '#F2D35A', '#8CD3F2', '#5AF2B0', '#9AA5B1', '#F25AD0',
];
export const COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;
