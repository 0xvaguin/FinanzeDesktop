import React, { useState } from 'react';
import { RepositoryError } from '../data/repository';
import { CATEGORY_COLORS } from '../domain/categories';
import { useApp } from '../state/AppProvider';
import { useCatalog } from '../ui/catalog';
import { Button, Card, Chip, Field, Screen, SwitchToggle, Txt } from '../ui/components';
import { MIN_TOUCH, radius, space } from '../ui/theme';
import { useTheme } from '../ui/ThemeProvider';
export function TelaCategorias() {
    const { repo, bump, notify } = useApp();
    const { p } = useTheme();
    const catalogo = useCatalog();
    const [tipoCategoria, setTipoCategoria] = useState('expense');
    const [mostrarArquivadas, setMostrarArquivadas] = useState(false);
    const [editando, setEditando] = useState(null);
    const [nome, setNome] = useState('');
    const [cor, setCor] = useState(CATEGORY_COLORS[0]);
    const [excluirDoOrcamento, setExcluirDoOrcamento] = useState(false);
    const [erros, setErros] = useState({});
    const [erroGeral, setErroGeral] = useState(null);
    const abrirModal = (proxima) => {
        setEditando(proxima);
        setErros({});
        setErroGeral(null);
        setNome(proxima.item?.name ?? '');
        setCor(proxima.item?.color ?? CATEGORY_COLORS[0]);
        setExcluirDoOrcamento(proxima.item?.excludeFromBudget ?? false);
    };
    const salvar = async () => {
        if (!editando)
            return;
        setErros({});
        setErroGeral(null);
        try {
            if (editando.item) {
                await repo.updateCategory(editando.item.id, {
                    name: nome,
                    color: cor,
                    excludeFromBudget: excluirDoOrcamento,
                });
            }
            else {
                await repo.createCategory({
                    name: nome,
                    type: editando.type,
                    color: cor,
                    excludeFromBudget: excluirDoOrcamento,
                });
            }
            bump();
            setEditando(null);
            notify('Categoria salva.');
        }
        catch (erro) {
            if (erro instanceof RepositoryError && erro.fieldErrors)
                setErros(erro.fieldErrors);
            else
                setErroGeral(erro instanceof Error ? erro.message : 'Não foi possível salvar.');
        }
    };
    const alternarArquivamento = async (item) => {
        try {
            await repo.setCategoryArchived(item.id, !item.isArchived);
            bump();
            notify(item.isArchived
                ? 'Categoria restaurada.'
                : 'Categoria arquivada. Os lançamentos antigos continuam intactos.');
        }
        catch (erro) {
            setErroGeral(erro instanceof Error ? erro.message : 'Não foi possível atualizar.');
        }
    };
    const categoriasFiltradas = catalogo.categories.filter((item) => item.type === tipoCategoria && (mostrarArquivadas || !item.isArchived));
    return (<Screen>
      <div style={{
            padding: space.lg,
            display: 'flex',
            flexDirection: 'column',
            gap: space.md,
            paddingBottom: 48,
        }}>
        <Txt variant="muted">
          Categorias podem ser criadas, editadas ou arquivadas. Rótulos de conta são informados diretamente nos
          lançamentos.
        </Txt>

        <div style={{
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            minHeight: MIN_TOUCH,
        }}>
          <Txt>Mostrar arquivadas</Txt>
          <SwitchToggle accessibilityLabel="Mostrar arquivadas" value={mostrarArquivadas} onValueChange={setMostrarArquivadas}/>
        </div>

        <Card>
          <div style={{ display: 'flex', flexDirection: 'row', gap: space.sm }}>
            <Chip label="Despesas" selected={tipoCategoria === 'expense'} onPress={() => setTipoCategoria('expense')} color={p.expense}/>
            <Chip label="Receitas" selected={tipoCategoria === 'income'} onPress={() => setTipoCategoria('income')} color={p.income}/>
          </div>

          {categoriasFiltradas.length === 0 ? <Txt variant="muted">Nenhuma categoria nesta lista.</Txt> : null}

          {categoriasFiltradas.map((item) => (<div key={item.id} style={{
                display: 'flex',
                flexDirection: 'row',
                alignItems: 'center',
                gap: space.sm,
                minHeight: MIN_TOUCH + 8,
                opacity: item.isArchived ? 0.55 : 1,
            }}>
              <span style={{
                width: 10,
                height: 10,
                borderRadius: 5,
                backgroundColor: item.color,
                flexShrink: 0,
            }}/>
              <div style={{ flex: 1, minWidth: 0 }}>
                <Txt numberOfLines={1}>{item.name}</Txt>
                <Txt variant="muted" numberOfLines={1}>
                  {item.excludeFromBudget
                ? 'Fora do orçamento'
                : item.isDefault
                    ? 'Padrão'
                    : 'Personalizada'}
                  {item.isArchived ? ' · arquivada' : ''}
                </Txt>
              </div>
              <Button label="Editar" kind="secondary" onPress={() => abrirModal({ item, type: item.type })}/>
              <Button label={item.isArchived ? 'Restaurar' : 'Arquivar'} kind="secondary" onPress={() => alternarArquivamento(item)}/>
            </div>))}

          <Button label="Nova categoria" onPress={() => abrirModal({ item: null, type: tipoCategoria })}/>
        </Card>

        {erroGeral ? <Txt color={p.danger}>{erroGeral}</Txt> : null}
      </div>

      {editando && (<div role="dialog" aria-modal="true" onClick={() => setEditando(null)} style={{
                position: 'fixed',
                inset: 0,
                backgroundColor: 'rgba(0, 0, 0, 0.65)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: space.xl,
                zIndex: 1200,
            }}>
          <div onClick={(e) => e.stopPropagation()} style={{
                backgroundColor: p.surface,
                borderRadius: radius.lg,
                padding: space.xl,
                display: 'flex',
                flexDirection: 'column',
                gap: space.lg,
                border: `1px solid ${p.border}`,
                width: '100%',
                maxWidth: 460,
            }}>
            <Txt variant="title">{editando.item ? 'Editar categoria' : 'Nova categoria'}</Txt>
            <Field label="Nome" value={nome} onChangeText={setNome} maxLength={30} autoFocus error={erros.name}/>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <Txt variant="label">Cor</Txt>
              <div style={{ display: 'flex', flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                {CATEGORY_COLORS.map((valorCor) => (<Chip key={valorCor} label={cor === valorCor ? 'Selecionada' : ' '} color={valorCor} selected={cor === valorCor} onPress={() => setCor(valorCor)}/>))}
              </div>
              {erros.color ? (<Txt variant="muted" color={p.danger}>
                  {erros.color}
                </Txt>) : null}
            </div>
            {editando.type === 'expense' && (<div style={{
                    display: 'flex',
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    minHeight: MIN_TOUCH,
                    gap: space.md,
                }}>
                <div style={{ flex: 1 }}>
                  <Txt>Não conta no orçamento</Txt>
                  <Txt variant="muted">Conta no saldo, mas não no total orçado.</Txt>
                </div>
                <SwitchToggle accessibilityLabel="Não conta no orçamento" value={excluirDoOrcamento} onValueChange={setExcluirDoOrcamento}/>
              </div>)}
            {erroGeral ? <Txt color={p.danger}>{erroGeral}</Txt> : null}
            <div style={{ display: 'flex', flexDirection: 'row', gap: space.sm }}>
              <Button label="Cancelar" kind="secondary" onPress={() => setEditando(null)} style={{ flex: 1 }}/>
              <Button label="Salvar" onPress={salvar} style={{ flex: 1 }}/>
            </div>
          </div>
        </div>)}
    </Screen>);
}
