import { useMemo } from 'react';
import { useApp } from '../state/AppProvider';
/** Consultas simples ao catalogo de categorias e rotulos de conta ja usados. */
export function useCatalog() {
    const { catalog } = useApp();
    return useMemo(() => {
        const mapaCategorias = new Map(catalog.categories.map((categoria) => [categoria.id, categoria]));
        return {
            accountSuggestions: catalog.accountSuggestions,
            categories: catalog.categories,
            categoryName: (id) => mapaCategorias.get(id)?.name ?? 'Categoria removida',
            categoryColor: (id, corPadrao = '#9AA5B1') => mapaCategorias.get(id)?.color ?? corPadrao,
            /** Ids de categorias que nao contam no orcamento usado. */
            excludedCategoryIds: catalog.categories.filter((c) => c.excludeFromBudget).map((c) => c.id),
            /** Categorias ativas para novos registros; keepId mantem visivel uma arquivada ja usada. */
            categoriesFor: (tipo, manterId) => catalog.categories.filter((c) => c.type === tipo && (!c.isArchived || c.id === manterId)),
        };
    }, [catalog]);
}
