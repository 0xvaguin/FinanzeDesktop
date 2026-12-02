import { parseBackup, serializeBackup } from '../domain/backup';
import { transactionsToCsv } from '../domain/csv';
import { todayLocal } from '../domain/dates';
const PREFIXO_ARQUIVO = 'finanze-';
export function cleanupExportCache() {
    // Na Web/Desktop o download e direto pelo navegador, sem arquivos temporarios em disco.
}
function baixarArquivoTexto(nomeArquivo, conteudo, tipoMime) {
    const blob = new Blob([conteudo], { type: `${tipoMime};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = nomeArquivo;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 2000);
}
/** Exporta o backup completo (JSON) e registra a data do ultimo backup. */
export async function exportBackupJson(repositorio) {
    const dados = await repositorio.exportAll();
    const textoJson = serializeBackup(dados, new Date().toISOString());
    const nomeArquivo = `${PREFIXO_ARQUIVO}backup-${todayLocal()}.json`;
    baixarArquivoTexto(nomeArquivo, textoJson, 'application/json');
    await repositorio.setLastBackupAt(new Date().toISOString());
}
/** Exporta os lancamentos em CSV (planilha). Nao conta como backup restauravel. */
export async function exportTransactionsCsv(repositorio) {
    const categorias = await repositorio.listCategories();
    const nomeDaCategoria = (id) => categorias.find((c) => c.id === id)?.name ?? id;
    const lancamentos = await repositorio.listAllTransactions();
    const textoCsv = transactionsToCsv(lancamentos, nomeDaCategoria);
    const nomeArquivo = `${PREFIXO_ARQUIVO}lancamentos-${todayLocal()}.csv`;
    baixarArquivoTexto(nomeArquivo, textoCsv, 'text/csv');
}
/** Abre o seletor de arquivos do sistema, le e valida o arquivo inteiro. Retorna null se cancelado. */
export async function pickAndParseBackup() {
    return new Promise((resolver) => {
        const seletor = document.createElement('input');
        seletor.type = 'file';
        seletor.accept = '.json,application/json,text/plain';
        let resolvido = false;
        const finalizar = (resultado) => {
            if (!resolvido) {
                resolvido = true;
                resolver(resultado);
            }
        };
        seletor.onchange = async () => {
            const arquivo = seletor.files?.[0];
            if (!arquivo) {
                finalizar(null);
                return;
            }
            try {
                const texto = await arquivo.text();
                finalizar(parseBackup(texto));
            }
            catch {
                finalizar({
                    ok: false,
                    issues: [{ path: 'arquivo', message: 'Não foi possível ler o arquivo selecionado.' }],
                });
            }
        };
        seletor.oncancel = () => finalizar(null);
        seletor.click();
    });
}
