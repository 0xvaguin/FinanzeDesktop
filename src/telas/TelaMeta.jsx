import React, { useEffect, useState } from 'react';
import { RepositoryError } from '../data/repository';
import { formatDateBR, maskDateBR, parseDateBR, todayLocal } from '../domain/dates';
import { goalProgress, savedCentsFor } from '../domain/goals';
import { formatBRL } from '../domain/money';
import { useApp } from '../state/AppProvider';
import { Button, Card, Chip, ConfirmDialog, Field, LoadingState, MoneyInput, Screen, Txt } from '../ui/components';
import { radius, space } from '../ui/theme';
import { useTheme } from '../ui/ThemeProvider';
export function TelaMeta({ params }) {
    const { id } = params;
    const { repo, bump, notify, fecharTela } = useApp();
    const { p } = useTheme();
    const editando = !!id;
    const [pronto, setPronto] = useState(!id);
    const [nome, setNome] = useState('');
    const [valorAlvoCentavos, setValorAlvoCentavos] = useState(0);
    const [textoData, setTextoData] = useState('');
    const [observacao, setObservacao] = useState('');
    const [arquivada, setArquivada] = useState(false);
    const [aportes, setAportes] = useState([]);
    const [erros, setErros] = useState({});
    const [erroGeral, setErroGeral] = useState(null);
    const [salvando, setSalvando] = useState(false);
    const [confirmarExclusao, setConfirmarExclusao] = useState(false);
    const [movimentacao, setMovimentacao] = useState(null);
    const [centavosMovimentacao, setCentavosMovimentacao] = useState(0);
    const [erroMovimentacao, setErroMovimentacao] = useState(null);
    const carregar = async () => {
        if (!id)
            return;
        const [metas, listaAportes] = await Promise.all([
            repo.listGoals(),
            repo.listGoalContributions(),
        ]);
        const meta = metas.find((g) => g.id === id);
        if (meta) {
            setNome(meta.name);
            setValorAlvoCentavos(meta.targetCents);
            setTextoData(meta.targetDate ? formatDateBR(meta.targetDate) : '');
            setObservacao(meta.note ?? '');
            setArquivada(meta.isArchived);
        }
        setAportes(listaAportes.filter((c) => c.goalId === id));
        setPronto(true);
    };
    useEffect(() => {
        if (!id)
            return;
        let ativo = true;
        Promise.all([repo.listGoals(), repo.listGoalContributions()]).then(([metas, listaAportes]) => {
            if (!ativo)
                return;
            const meta = metas.find((g) => g.id === id);
            if (meta) {
                setNome(meta.name);
                setValorAlvoCentavos(meta.targetCents);
                setTextoData(meta.targetDate ? formatDateBR(meta.targetDate) : '');
                setObservacao(meta.note ?? '');
                setArquivada(meta.isArchived);
            }
            setAportes(listaAportes.filter((c) => c.goalId === id));
            setPronto(true);
        });
        return () => {
            ativo = false;
        };
    }, [id, repo]);
    const guardado = savedCentsFor(id ?? '', aportes);
    const progresso = goalProgress({ targetCents: valorAlvoCentavos }, guardado);
    const salvar = async () => {
        setErroGeral(null);
        setErros({});
        const dataAlvo = textoData.trim() === '' ? undefined : parseDateBR(textoData);
        if (textoData.trim() !== '' && !dataAlvo) {
            setErros({ targetDate: 'Informe uma data válida (dd/mm/aaaa).' });
            return;
        }
        setSalvando(true);
        try {
            const dados = {
                name: nome,
                targetCents: valorAlvoCentavos,
                note: observacao,
                ...(dataAlvo ? { targetDate: dataAlvo } : {}),
            };
            if (editando && id)
                await repo.updateGoal(id, dados);
            else
                await repo.createGoal(dados);
            bump();
            notify(editando ? 'Meta atualizada.' : 'Meta criada.');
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
            await repo.deleteGoal(id);
            bump();
            notify('Meta excluída.');
            fecharTela();
        }
        catch (erro) {
            setConfirmarExclusao(false);
            setErroGeral(erro instanceof Error ? erro.message : 'Não foi possível excluir.');
        }
    };
    const alternarArquivo = async () => {
        if (!id)
            return;
        try {
            await repo.setGoalArchived(id, !arquivada);
            bump();
            notify(arquivada ? 'Meta restaurada.' : 'Meta arquivada.');
            fecharTela();
        }
        catch (erro) {
            setErroGeral(erro instanceof Error ? erro.message : 'Não foi possível atualizar.');
        }
    };
    const confirmarMovimentacao = async () => {
        if (!id || !movimentacao)
            return;
        setErroMovimentacao(null);
        if (centavosMovimentacao === 0) {
            setErroMovimentacao('Informe um valor maior que zero.');
            return;
        }
        if (movimentacao === 'withdraw' && centavosMovimentacao > guardado) {
            setErroMovimentacao('O valor é maior que o guardado nesta meta.');
            return;
        }
        try {
            await repo.addGoalContribution(id, {
                amountCents: movimentacao === 'add' ? centavosMovimentacao : -centavosMovimentacao,
                date: todayLocal(),
            });
            bump();
            notify(movimentacao === 'add' ? 'Aporte registrado.' : 'Retirada registrada.');
            setMovimentacao(null);
            setCentavosMovimentacao(0);
            await carregar();
        }
        catch (erro) {
            setErroMovimentacao(erro instanceof Error ? erro.message : 'Não foi possível salvar.');
        }
    };
    const removerAporte = async (idAporte) => {
        try {
            await repo.deleteGoalContribution(idAporte);
            bump();
            await carregar();
        }
        catch (erro) {
            setErroGeral(erro instanceof Error ? erro.message : 'Não foi possível remover.');
        }
    };
    return (<Screen>
      <div style={{
            padding: space.lg,
            display: 'flex',
            flexDirection: 'column',
            gap: space.lg,
            paddingBottom: 48,
        }}>
        {!pronto ? (<LoadingState />) : (<>
            {editando && (<Card>
                <Txt variant="label">Guardado</Txt>
                <Txt variant="big" color={progresso.isComplete ? p.income : p.text}>
                  {formatBRL(guardado)}
                </Txt>
                <Txt variant="muted">
                  de {formatBRL(valorAlvoCentavos)} · {progresso.percent}%
                  {progresso.isComplete ? ' · meta atingida' : ''}
                </Txt>
                <div style={{
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: p.surface2,
                    overflow: 'hidden',
                }}>
                  <div style={{
                    height: 8,
                    width: `${Math.min(100, Math.max(2, progresso.percent))}%`,
                    backgroundColor: progresso.isComplete ? p.income : p.accent,
                }}/>
                </div>
                <div style={{ display: 'flex', flexDirection: 'row', gap: space.sm, marginTop: space.sm }}>
                  <Button label="Guardar dinheiro" onPress={() => {
                    setMovimentacao('add');
                    setCentavosMovimentacao(0);
                    setErroMovimentacao(null);
                }} style={{ flex: 1 }}/>
                  <Button label="Retirar" kind="secondary" onPress={() => {
                    setMovimentacao('withdraw');
                    setCentavosMovimentacao(0);
                    setErroMovimentacao(null);
                }} style={{ flex: 1 }} disabled={guardado <= 0}/>
                </div>
              </Card>)}

            <Field label="Nome" value={nome} onChangeText={setNome} placeholder="Ex.: Viagem para a praia" maxLength={60} autoFocus={!editando} error={erros.name}/>
            <MoneyInput label="Valor da meta" cents={valorAlvoCentavos} onChange={setValorAlvoCentavos} error={erros.target}/>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <Field label="Data alvo (opcional)" value={textoData} onChangeText={(t) => setTextoData(maskDateBR(t))} placeholder="dd/mm/aaaa" maxLength={10} error={erros.targetDate}/>
              {textoData !== '' && (<div>
                  <Chip label="Remover data" onPress={() => setTextoData('')}/>
                </div>)}
            </div>
            <Field label="Observação (opcional)" value={observacao} onChangeText={setObservacao} maxLength={200} error={erros.note}/>

            {erroGeral ? <Txt color={p.danger}>{erroGeral}</Txt> : null}
            <Button label={salvando ? 'Salvando…' : 'Salvar'} onPress={salvar} loading={salvando}/>
            {editando && (<Button label={arquivada ? 'Restaurar meta' : 'Arquivar meta'} kind="secondary" onPress={alternarArquivo}/>)}
            {editando && (<Button label="Excluir meta" kind="danger" onPress={() => setConfirmarExclusao(true)}/>)}

            {editando && aportes.length > 0 && (<Card>
                <Txt variant="label">Histórico</Txt>
                {[...aportes].reverse().map((aporte) => (<div key={aporte.id} style={{
                        display: 'flex',
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: space.sm,
                    }}>
                    <div style={{ flex: 1 }}>
                      <Txt color={aporte.amountCents < 0 ? p.expense : p.income}>
                        {aporte.amountCents < 0 ? '- ' : '+ '}
                        {formatBRL(Math.abs(aporte.amountCents))}
                      </Txt>
                      <Txt variant="muted">
                        {formatDateBR(aporte.date)}
                        {aporte.note ? ` · ${aporte.note}` : ''}
                      </Txt>
                    </div>
                    <Button label="Remover" kind="secondary" onPress={() => removerAporte(aporte.id)}/>
                  </div>))}
              </Card>)}
          </>)}
      </div>

      {movimentacao && (<div role="dialog" aria-modal="true" onClick={() => setMovimentacao(null)} style={{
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
                gap: space.md,
                border: `1px solid ${p.border}`,
                width: '100%',
                maxWidth: 420,
            }}>
            <Txt variant="heading">
              {movimentacao === 'add' ? 'Guardar dinheiro nesta meta' : 'Retirar desta meta'}
            </Txt>
            {movimentacao === 'withdraw' ? <Txt variant="muted">Disponível: {formatBRL(guardado)}</Txt> : null}
            <MoneyInput label="Valor" cents={centavosMovimentacao} onChange={setCentavosMovimentacao} autoFocus/>
            {erroMovimentacao ? <Txt color={p.danger}>{erroMovimentacao}</Txt> : null}
            <div style={{ display: 'flex', flexDirection: 'row', gap: space.sm }}>
              <Button label="Cancelar" kind="secondary" onPress={() => setMovimentacao(null)} style={{ flex: 1 }}/>
              <Button label={movimentacao === 'add' ? 'Guardar' : 'Retirar'} onPress={confirmarMovimentacao} style={{ flex: 1 }}/>
            </div>
          </div>
        </div>)}

      <ConfirmDialog visible={confirmarExclusao} title="Excluir meta?" message="A meta e todo o seu histórico de aportes serão removidos. Esta ação não pode ser desfeita." confirmLabel="Excluir" destructive onConfirm={remover} onCancel={() => setConfirmarExclusao(false)}/>
    </Screen>);
}
