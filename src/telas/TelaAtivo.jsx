import React, { useEffect, useState } from 'react';
import { RepositoryError } from '../data/repository';
import { formatDateBR, maskDateBR, parseDateBR, todayLocal } from '../domain/dates';
import { computeInvestedCents, formatBRL, formatQuantity, parseQuantity } from '../domain/money';
import { INVESTMENT_TYPES, INVESTMENT_TYPE_LABELS, } from '../domain/types';
import { fetchB3Quote, searchB3Tickers } from '../services/b3Quotes';
import { useApp } from '../state/AppProvider';
import { Button, Card, Chip, ConfirmDialog, Field, MoneyInput, Screen, Txt } from '../ui/components';
import { space } from '../ui/theme';
import { useTheme } from '../ui/ThemeProvider';
function tipoParaCotacaoB3(cotacao) {
    if (cotacao.subType === 'etf')
        return 'etf';
    if (cotacao.subType === 'fii' || cotacao.assetType === 'fund')
        return 'fundo';
    if (cotacao.subType === 'bdr' || cotacao.assetType === 'bdr')
        return 'outro';
    if (cotacao.subType === 'unit' || cotacao.assetType === 'stock')
        return 'acoes';
    return 'outro';
}
function formatarDataConsulta(valorIso) {
    const data = new Date(valorIso);
    if (Number.isNaN(data.getTime()))
        return 'agora';
    const dataLocal = `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}-${String(data.getDate()).padStart(2, '0')}`;
    return `${formatDateBR(dataLocal)} às ${String(data.getHours()).padStart(2, '0')}:${String(data.getMinutes()).padStart(2, '0')}`;
}
export function TelaAtivo({ params }) {
    const { id } = params;
    const { repo, bump, notify, abrirTela, fecharTela } = useApp();
    const { p } = useTheme();
    const editando = !!id;
    const [pronto, setPronto] = useState(false);
    const [nome, setNome] = useState('');
    const [tipo, setTipo] = useState('cdb');
    const [ticker, setTicker] = useState('');
    const [statusCotacao, setStatusCotacao] = useState('manual');
    const [atualizarHistoricoCotacao, setAtualizarHistoricoCotacao] = useState(false);
    const [textoBuscaCotacao, setTextoBuscaCotacao] = useState('');
    const [resultadosCotacao, setResultadosCotacao] = useState([]);
    const [cotacaoSelecionada, setCotacaoSelecionada] = useState(null);
    const [buscandoCotacao, setBuscandoCotacao] = useState(false);
    const [mensagemCotacao, setMensagemCotacao] = useState(null);
    const [valorAplicado, setValorAplicado] = useState(0);
    const [textoQuantidade, setTextoQuantidade] = useState('');
    const [precoMedioCentavos, setPrecoMedioCentavos] = useState(0);
    const [arquivado, setArquivado] = useState(false);
    const [valorMercado, setValorMercado] = useState(0);
    const [valorMercadoEditado, setValorMercadoEditado] = useState(false);
    const [textoData, setTextoData] = useState(formatDateBR(todayLocal()));
    const [observacao, setObservacao] = useState('');
    const [atualizadoEm, setAtualizadoEm] = useState(null);
    const [historico, setHistorico] = useState([]);
    const [erros, setErros] = useState({});
    const [erroGeral, setErroGeral] = useState(null);
    const [salvando, setSalvando] = useState(false);
    const [confirmarExclusao, setConfirmarExclusao] = useState(false);
    const [ofertaAporteExtrato, setOfertaAporteExtrato] = useState(null);
    useEffect(() => {
        let ativo = true;
        (async () => {
            try {
                if (id) {
                    const item = (await repo.listInvestments()).find((i) => i.id === id);
                    if (item) {
                        setNome(item.name);
                        setTipo(item.type);
                        setTicker(item.ticker ?? '');
                        setStatusCotacao(item.quoteStatus);
                        setValorAplicado(item.investedAmountCents);
                        setArquivado(item.isArchived);
                        if (item.quantityScaled !== undefined && item.averagePriceCents !== undefined) {
                            setTextoQuantidade(formatQuantity(item.quantityScaled, item.quantityScale ?? 0));
                            setPrecoMedioCentavos(item.averagePriceCents);
                        }
                        setValorMercado(item.marketValueCents);
                        setValorMercadoEditado(true);
                        setTextoData(formatDateBR(item.purchaseDate));
                        setObservacao(item.note ?? '');
                        setAtualizadoEm(item.marketValueUpdatedAt);
                        setHistorico((await repo.listInvestmentValueEntries()).filter((e) => e.investmentId === id));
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
    }, [repo, id]);
    const quantidade = textoQuantidade.trim() === '' ? null : parseQuantity(textoQuantidade);
    const temQuantidade = textoQuantidade.trim() !== '';
    const valorDerivado = quantidade && precoMedioCentavos > 0
        ? computeInvestedCents(quantidade.scaled, quantidade.scale, precoMedioCentavos)
        : null;
    const aplicadoEfetivo = valorDerivado ?? valorAplicado;
    const valorMercadoExibido = valorMercadoEditado ? valorMercado : aplicadoEfetivo;
    const podeAplicarCotacao = !!quantidade && quantidade.scaled > 0 && precoMedioCentavos > 0 && valorDerivado !== null && valorDerivado > 0;
    const aplicarCotacaoNaPosicao = (cotacao) => {
        if (!podeAplicarCotacao || !quantidade) {
            setMensagemCotacao('Para calcular o valor total da posição, informe uma quantidade e um preço médio válidos. A cotação unitária continuará disponível acima.');
            return;
        }
        const valorPosicao = computeInvestedCents(quantidade.scaled, quantidade.scale, cotacao.lastPriceCents);
        if (valorPosicao === null || valorPosicao <= 0) {
            setMensagemCotacao('O valor calculado com essa cotação ultrapassa o limite permitido.');
            return;
        }
        setCotacaoSelecionada(cotacao);
        setValorMercado(valorPosicao);
        setValorMercadoEditado(true);
        setStatusCotacao('available');
        setAtualizarHistoricoCotacao(true);
        setMensagemCotacao(`Cotação de ${cotacao.symbol} aplicada ao valor de mercado. Revise o total e clique em Salvar para registrar no histórico.`);
    };
    const buscarCotacoes = async () => {
        setMensagemCotacao(null);
        setResultadosCotacao([]);
        setCotacaoSelecionada(null);
        if (textoBuscaCotacao.trim().length < 2) {
            setMensagemCotacao('Digite pelo menos 2 caracteres para buscar um ticker ou empresa.');
            return;
        }
        setBuscandoCotacao(true);
        try {
            const resultados = await searchB3Tickers(textoBuscaCotacao);
            setResultadosCotacao(resultados);
            if (resultados.length === 0) {
                setMensagemCotacao('Nenhum ativo da B3 com preço disponível foi encontrado.');
            }
        }
        catch (erro) {
            setMensagemCotacao(erro instanceof Error ? erro.message : 'Não foi possível buscar cotações.');
        }
        finally {
            setBuscandoCotacao(false);
        }
    };
    const selecionarCotacao = (cotacao) => {
        setTicker(cotacao.symbol);
        setTipo(tipoParaCotacaoB3(cotacao));
        if (!nome.trim())
            setNome(cotacao.name);
        setCotacaoSelecionada(cotacao);
        setResultadosCotacao([]);
        setStatusCotacao('manual');
        setAtualizarHistoricoCotacao(false);
        setMensagemCotacao('Ativo selecionado. A cotação só altera o valor atual depois de você aplicá-la.');
    };
    const atualizarCotacaoAtual = async () => {
        setMensagemCotacao(null);
        if (ticker.trim().length < 2) {
            setMensagemCotacao('Informe um ticker antes de atualizar a cotação.');
            return;
        }
        setBuscandoCotacao(true);
        try {
            const cotacao = await fetchB3Quote(ticker);
            setCotacaoSelecionada(cotacao);
            if (podeAplicarCotacao)
                aplicarCotacaoNaPosicao(cotacao);
            else {
                setMensagemCotacao(`Preço unitário consultado: ${formatBRL(cotacao.lastPriceCents)}. Informe quantidade e preço médio para calcular o valor da posição.`);
            }
        }
        catch (erro) {
            setMensagemCotacao(erro instanceof Error ? erro.message : 'Não foi possível atualizar a cotação.');
        }
        finally {
            setBuscandoCotacao(false);
        }
    };
    const salvar = async () => {
        setErroGeral(null);
        setErros({});
        const dataCompra = parseDateBR(textoData);
        if (!dataCompra) {
            setErros({ purchaseDate: 'Informe uma data válida (dd/mm/aaaa).' });
            return;
        }
        setSalvando(true);
        try {
            if (temQuantidade && !quantidade) {
                setErros({ quantity: 'Quantidade inválida. Use até 8 casas, ex.: 10,5.' });
                setSalvando(false);
                return;
            }
            const dadosBase = {
                name: nome,
                type: tipo,
                ticker,
                investedAmountCents: aplicadoEfetivo,
                purchaseDate: dataCompra,
                note: observacao,
                quoteStatus: statusCotacao,
                quoteRefresh: atualizarHistoricoCotacao,
                ...(quantidade
                    ? {
                        quantityScaled: quantidade.scaled,
                        quantityScale: quantidade.scale,
                        averagePriceCents: precoMedioCentavos,
                    }
                    : {}),
            };
            if (editando && id) {
                await repo.updateInvestment(id, { ...dadosBase, marketValueCents: valorMercadoExibido });
                bump();
                notify('Ativo atualizado.');
                fecharTela();
            }
            else {
                await repo.createInvestment(valorMercadoEditado ? { ...dadosBase, marketValueCents: valorMercado } : dadosBase);
                bump();
                notify('Ativo cadastrado.');
                setOfertaAporteExtrato({ cents: aplicadoEfetivo, date: dataCompra, name: nome.trim() });
            }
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
            await repo.deleteInvestment(id);
            bump();
            notify('Ativo excluído.');
            fecharTela();
        }
        catch (erro) {
            setConfirmarExclusao(false);
            setErroGeral(erro instanceof Error ? erro.message : 'Não foi possível excluir.');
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
        {pronto && (<>
            <Field label="Nome" value={nome} onChangeText={setNome} placeholder="Ex.: CDB Banco X" maxLength={60} error={erros.name} autoFocus={!editando}/>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <Txt variant="label">Tipo</Txt>
              <div style={{ display: 'flex', flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                {INVESTMENT_TYPES.map((t) => (<Chip key={t} label={INVESTMENT_TYPE_LABELS[t]} selected={tipo === t} onPress={() => setTipo(t)}/>))}
              </div>
              {erros.type ? (<Txt variant="muted" color={p.danger}>
                  {erros.type}
                </Txt>) : null}
            </div>

            <Field label="Ticker (opcional)" value={ticker} onChangeText={(valor) => {
                setTicker(valor.toUpperCase());
                setCotacaoSelecionada(null);
                setStatusCotacao('manual');
                setAtualizarHistoricoCotacao(false);
                setMensagemCotacao(null);
            }} placeholder="Ex.: PETR4" maxLength={12} error={erros.ticker}/>

            <Card>
              <Txt variant="heading">Buscar cotação na B3</Txt>
              <Txt variant="muted">
                Fonte brapi.dev. Pesquise por ticker ou nome de empresa. A consulta é manual; o preço resumido pode
                estar defasado e não indica necessariamente o horário da negociação.
              </Txt>
              <Field label="Ticker ou empresa" value={textoBuscaCotacao} onChangeText={setTextoBuscaCotacao} placeholder="Ex.: PETR4 ou Petrobras" maxLength={80} onSubmitEditing={buscarCotacoes}/>
              <Button label={buscandoCotacao ? 'Consultando…' : 'Buscar ativos'} onPress={buscarCotacoes} loading={buscandoCotacao}/>
              {editando && ticker.trim().length >= 2 ? (<Button label={buscandoCotacao ? 'Consultando…' : `Atualizar cotação de ${ticker.toUpperCase()}`} kind="secondary" onPress={atualizarCotacaoAtual} loading={buscandoCotacao}/>) : null}
              {resultadosCotacao.slice(0, 8).map((cotacao) => (<Button key={cotacao.symbol} label={`${cotacao.symbol} · ${cotacao.name} · ${formatBRL(cotacao.lastPriceCents)}${cotacao.changePercent === undefined
                    ? ''
                    : ` · ${cotacao.changePercent > 0 ? '+' : ''}${cotacao.changePercent
                        .toFixed(2)
                        .replace('.', ',')}%`}`} kind="secondary" onPress={() => selecionarCotacao(cotacao)}/>))}
              {cotacaoSelecionada ? (<div style={{ display: 'flex', flexDirection: 'column', gap: space.xs }}>
                  <Txt variant="label">Cotação selecionada</Txt>
                  <Txt variant="heading">
                    {cotacaoSelecionada.symbol} · {formatBRL(cotacaoSelecionada.lastPriceCents)} por unidade
                  </Txt>
                  <Txt variant="muted">
                    Consulta brapi.dev realizada em {formatarDataConsulta(cotacaoSelecionada.requestedAt)}. O dado
                    pode estar atrasado.
                  </Txt>
                  <Button label="Aplicar cotação ao valor de mercado" kind="secondary" onPress={() => aplicarCotacaoNaPosicao(cotacaoSelecionada)} disabled={!podeAplicarCotacao}/>
                  {!podeAplicarCotacao ? (<Txt variant="muted">
                      Informe quantidade e preço médio válidos para calcular o valor total da posição.
                    </Txt>) : null}
                </div>) : null}
              {mensagemCotacao ? (<Txt variant="muted" color={p.warn}>
                  {mensagemCotacao}
                </Txt>) : null}
            </Card>

            <Field label="Quantidade (opcional)" value={textoQuantidade} onChangeText={(valor) => {
                setTextoQuantidade(valor);
                if (statusCotacao === 'available') {
                    setStatusCotacao('manual');
                    setAtualizarHistoricoCotacao(false);
                    setMensagemCotacao('Quantidade alterada. Aplique novamente a cotação para recalcular o valor da posição.');
                }
            }} placeholder="Ex.: 10 ou 10,5" error={erros.quantity}/>

            {temQuantidade ? (<MoneyInput label="Preço médio" cents={precoMedioCentavos} onChange={(valor) => {
                    setPrecoMedioCentavos(valor);
                    if (statusCotacao === 'available') {
                        setStatusCotacao('manual');
                        setAtualizarHistoricoCotacao(false);
                        setMensagemCotacao('Preço médio alterado. Aplique novamente a cotação para recalcular o valor da posição.');
                    }
                }} error={erros.averagePrice}/>) : null}

            {valorDerivado !== null ? (<div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <Txt variant="label">Valor aplicado (calculado)</Txt>
                <Txt variant="heading">{formatBRL(valorDerivado)}</Txt>
                <Txt variant="muted">Quantidade × preço médio.</Txt>
              </div>) : (<MoneyInput label="Valor aplicado" cents={valorAplicado} onChange={setValorAplicado} error={erros.invested}/>)}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <MoneyInput label="Valor de mercado atual" cents={valorMercadoExibido} onChange={(c) => {
                setValorMercado(c);
                setValorMercadoEditado(true);
                setStatusCotacao('manual');
                setAtualizarHistoricoCotacao(false);
                setMensagemCotacao(null);
            }} error={erros.marketValue}/>
              <Txt variant="muted">
                {editando && atualizadoEm
                ? atualizarHistoricoCotacao && cotacaoSelecionada
                    ? `Cotação consultada em ${formatarDataConsulta(cotacaoSelecionada.requestedAt)}; o novo valor será registrado ao salvar.`
                    : `Último valor salvo em ${formatDateBR(atualizadoEm)}. Ao alterar e salvar, o valor anterior permanece no histórico.`
                : 'Você pode informar o valor manualmente ou aplicar uma cotação encontrada. Se não alterar, começa igual ao valor aplicado.'}
              </Txt>
            </div>

            <Field label="Data da aplicação" value={textoData} onChangeText={(t) => setTextoData(maskDateBR(t))} placeholder="dd/mm/aaaa" maxLength={10} error={erros.purchaseDate}/>
            <Field label="Observação (opcional)" value={observacao} onChangeText={setObservacao} maxLength={200} error={erros.note}/>

            {erroGeral ? <Txt color={p.danger}>{erroGeral}</Txt> : null}
            <Button label={salvando ? 'Salvando…' : 'Salvar'} onPress={salvar} loading={salvando}/>

            {editando && (<Button label={arquivado ? 'Restaurar ativo' : 'Arquivar ativo'} kind="secondary" onPress={async () => {
                    try {
                        await repo.setInvestmentArchived(id, !arquivado);
                        bump();
                        notify(arquivado ? 'Ativo restaurado.' : 'Ativo arquivado. O histórico continua guardado.');
                        fecharTela();
                    }
                    catch (erro) {
                        setErroGeral(erro instanceof Error ? erro.message : 'Não foi possível atualizar.');
                    }
                }}/>)}
            {editando && (<Button label="Excluir ativo" kind="danger" onPress={() => setConfirmarExclusao(true)}/>)}

            {editando && historico.length > 0 && (<Card>
                <Txt variant="label">Histórico de valores registrados</Txt>
                {[...historico].reverse().map((entrada) => (<div key={entrada.id} style={{ display: 'flex', flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Txt variant="muted">{formatDateBR(entrada.recordedAt)}</Txt>
                    <Txt>{formatBRL(entrada.marketValueCents)}</Txt>
                  </div>))}
              </Card>)}
          </>)}
      </div>

      <ConfirmDialog visible={confirmarExclusao} title="Excluir ativo?" message="O ativo e todo o seu histórico de valores serão removidos. Esta ação não pode ser desfeita." confirmLabel="Excluir" destructive onConfirm={remover} onCancel={() => setConfirmarExclusao(false)}/>

      <ConfirmDialog visible={!!ofertaAporteExtrato} title="Registrar o aporte no Extrato?" message={ofertaAporteExtrato
            ? `Cria uma despesa de ${formatBRL(ofertaAporteExtrato.cents)} na categoria Investimentos, com a data da aplicação. Você pode ajustar antes de salvar.`
            : ''} confirmLabel="Registrar" onConfirm={() => {
            const oferta = ofertaAporteExtrato;
            setOfertaAporteExtrato(null);
            if (oferta) {
                abrirTela('transaction', {
                    prefillAmount: String(oferta.cents),
                    prefillDate: oferta.date,
                    prefillDescription: `Aporte ${oferta.name}`,
                });
            }
        }} onCancel={() => {
            setOfertaAporteExtrato(null);
            fecharTela();
        }}/>
    </Screen>);
}
