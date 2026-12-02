import React, { useEffect, useState } from 'react';
import { RepositoryError } from '../data/repository';
import { addDays, formatDateBR, maskDateBR, parseDateBR, todayLocal } from '../domain/dates';
import { lastUsedDefaults } from '../domain/statement';
import { useApp } from '../state/AppProvider';
import { useCatalog } from '../ui/catalog';
import { Button, Chip, ConfirmDialog, Field, MoneyInput, Screen, Txt } from '../ui/components';
import { space } from '../ui/theme';
import { useTheme } from '../ui/ThemeProvider';
export function TelaLancamento({ params, }) {
    const { id, repeatId, prefillType, prefillAmount, prefillDate, prefillDescription } = params;
    const { repo, bump, notify, fecharTela } = useApp();
    const { p } = useTheme();
    const catalogo = useCatalog();
    const editando = !!id;
    const [pronto, setPronto] = useState(false);
    const [tipo, setTipo] = useState('expense');
    const [centavos, setCentavos] = useState(0);
    const [categoriaId, setCategoriaId] = useState('');
    const [textoData, setTextoData] = useState(formatDateBR(todayLocal()));
    const [conta, setConta] = useState('');
    const [descricao, setDescricao] = useState('');
    const [erros, setErros] = useState({});
    const [erroGeral, setErroGeral] = useState(null);
    const [salvando, setSalvando] = useState(false);
    const [confirmarExclusao, setConfirmarExclusao] = useState(false);
    useEffect(() => {
        let ativo = true;
        (async () => {
            try {
                const todas = await repo.listAllTransactions();
                const origem = todas.find((t) => t.id === (id ?? repeatId));
                if (origem) {
                    setTipo(origem.type);
                    setCentavos(origem.amountCents);
                    setCategoriaId(origem.categoryId);
                    setConta(origem.account);
                    setDescricao(origem.description);
                    if (editando)
                        setTextoData(formatDateBR(origem.date));
                }
                else {
                    const padraoRecente = lastUsedDefaults(todas);
                    if (padraoRecente) {
                        setConta(padraoRecente.account);
                        setTipo(prefillAmount ? 'expense' : padraoRecente.type);
                    }
                    if (prefillType === 'income' || prefillType === 'expense') {
                        setTipo(prefillType);
                    }
                    if (prefillAmount) {
                        setTipo('expense');
                        setCategoriaId('investimentos');
                        setCentavos(Number(prefillAmount) || 0);
                        if (prefillDate)
                            setTextoData(formatDateBR(prefillDate));
                        if (prefillDescription)
                            setDescricao(prefillDescription);
                    }
                }
            }
            finally {
                if (ativo)
                    setPronto(true);
            }
        })();
        return () => {
            ativo = false;
        };
    }, [repo, id, repeatId, editando, prefillType, prefillAmount, prefillDate, prefillDescription]);
    const alterarTipo = (proximoTipo) => {
        setTipo(proximoTipo);
        if (!catalogo.categoriesFor(proximoTipo).some((c) => c.id === categoriaId)) {
            setCategoriaId('');
        }
    };
    const salvar = async () => {
        setErroGeral(null);
        setErros({});
        const dataIso = parseDateBR(textoData);
        if (!dataIso) {
            setErros({ date: 'Informe uma data válida (dd/mm/aaaa).' });
            return;
        }
        setSalvando(true);
        try {
            const dadosEntrada = {
                type: tipo,
                amountCents: centavos,
                date: dataIso,
                categoryId: categoriaId,
                account: conta,
                description: descricao,
            };
            if (editando && id)
                await repo.updateTransaction(id, dadosEntrada);
            else
                await repo.createTransaction(dadosEntrada);
            bump();
            notify(editando ? 'Lançamento atualizado.' : 'Lançamento salvo.');
            fecharTela();
        }
        catch (erro) {
            if (erro instanceof RepositoryError && erro.fieldErrors) {
                setErros(erro.fieldErrors);
            }
            else {
                setErroGeral(erro instanceof Error ? erro.message : 'Não foi possível salvar.');
            }
        }
        finally {
            setSalvando(false);
        }
    };
    const remover = async () => {
        if (!id)
            return;
        try {
            await repo.deleteTransaction(id);
            bump();
            notify('Lançamento excluído.', {
                label: 'Desfazer',
                onPress: () => {
                    repo.restoreTransaction(id).then(bump).catch(() => undefined);
                },
            });
            fecharTela();
        }
        catch (erro) {
            setConfirmarExclusao(false);
            setErroGeral(erro instanceof Error ? erro.message : 'Não foi possível excluir.');
        }
    };
    const hoje = todayLocal();
    const sugestoesFiltradas = catalogo.accountSuggestions
        .filter((rotulo) => rotulo.toLocaleLowerCase('pt-BR').includes(conta.trim().toLocaleLowerCase('pt-BR')) &&
        rotulo.toLocaleLowerCase('pt-BR') !== conta.trim().toLocaleLowerCase('pt-BR'))
        .slice(0, 5);
    return (<Screen>
      <div style={{
            padding: space.lg,
            display: 'flex',
            flexDirection: 'column',
            gap: space.lg,
            paddingBottom: 48,
        }}>
        {pronto && (<>
            <MoneyInput label="Valor" cents={centavos} onChange={setCentavos} error={erros.amount} autoFocus={!editando}/>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <Txt variant="label">Tipo</Txt>
              <div style={{ display: 'flex', flexDirection: 'row', gap: space.sm }}>
                <Chip label="Despesa" selected={tipo === 'expense'} color={p.expense} onPress={() => alterarTipo('expense')}/>
                <Chip label="Receita" selected={tipo === 'income'} color={p.income} onPress={() => alterarTipo('income')}/>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <Txt variant="label">Categoria</Txt>
              <div style={{ display: 'flex', flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                {catalogo.categoriesFor(tipo, categoriaId).map((c) => (<Chip key={c.id} label={c.name} color={c.color} selected={categoriaId === c.id} onPress={() => setCategoriaId(c.id)}/>))}
              </div>
              {erros.category ? (<Txt variant="muted" color={p.danger}>
                  {erros.category}
                </Txt>) : null}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <Field label="Data" value={textoData} onChangeText={(t) => setTextoData(maskDateBR(t))} placeholder="dd/mm/aaaa" maxLength={10} error={erros.date}/>
              <div style={{ display: 'flex', flexDirection: 'row', gap: space.sm }}>
                <Chip label="Hoje" selected={parseDateBR(textoData) === hoje} onPress={() => setTextoData(formatDateBR(hoje))}/>
                <Chip label="Ontem" selected={parseDateBR(textoData) === addDays(hoje, -1)} onPress={() => setTextoData(formatDateBR(addDays(hoje, -1)))}/>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: space.sm }}>
              <Field label="Conta ou rótulo" value={conta} onChangeText={setConta} placeholder="Ex.: Nubank, Dinheiro" maxLength={40} error={erros.account}/>
              {sugestoesFiltradas.length > 0 && (<div style={{ display: 'flex', flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                  {sugestoesFiltradas.map((rotulo) => (<Chip key={rotulo} label={rotulo} onPress={() => setConta(rotulo)}/>))}
                </div>)}
            </div>

            <Field label="Descrição" value={descricao} onChangeText={setDescricao} placeholder="Ex.: Almoço" maxLength={80} error={erros.description} onSubmitEditing={salvar}/>

            {erroGeral ? <Txt color={p.danger}>{erroGeral}</Txt> : null}
            <Button label={salvando ? 'Salvando…' : 'Salvar'} onPress={salvar} loading={salvando}/>
            {editando && (<Button label="Excluir lançamento" kind="danger" onPress={() => setConfirmarExclusao(true)}/>)}
          </>)}
      </div>

      <ConfirmDialog visible={confirmarExclusao} title="Excluir lançamento?" message="Esta ação não pode ser desfeita." confirmLabel="Excluir" destructive onConfirm={remover} onCancel={() => setConfirmarExclusao(false)}/>
    </Screen>);
}
