import initSqlJs from 'sql.js';
const NOME_BANCO_IDB = 'finanze_banco_local';
const NOME_TABELA_IDB = 'arquivos_sqlite';
const CHAVE_ARQUIVO = 'finanze.db';
function abrirIndexedDB() {
    return new Promise((resolver, rejeitar) => {
        const requisicao = indexedDB.open(NOME_BANCO_IDB, 1);
        requisicao.onupgradeneeded = () => {
            const db = requisicao.result;
            if (!db.objectStoreNames.contains(NOME_TABELA_IDB)) {
                db.createObjectStore(NOME_TABELA_IDB);
            }
        };
        requisicao.onsuccess = () => resolver(requisicao.result);
        requisicao.onerror = () => rejeitar(requisicao.error ?? new Error('Erro ao abrir o armazenamento local.'));
    });
}
async function carregarBytesSalvos() {
    if (typeof indexedDB === 'undefined')
        return null;
    try {
        const db = await abrirIndexedDB();
        return await new Promise((resolver, rejeitar) => {
            const transacao = db.transaction(NOME_TABELA_IDB, 'readonly');
            const loja = transacao.objectStore(NOME_TABELA_IDB);
            const pedido = loja.get(CHAVE_ARQUIVO);
            pedido.onsuccess = () => {
                const resultado = pedido.result;
                resolver(resultado instanceof Uint8Array ? resultado : null);
            };
            pedido.onerror = () => rejeitar(pedido.error);
        });
    }
    catch {
        return null;
    }
}
async function salvarBytesNoNavegador(bytes) {
    if (typeof indexedDB === 'undefined')
        return;
    try {
        const db = await abrirIndexedDB();
        await new Promise((resolver, rejeitar) => {
            const transacao = db.transaction(NOME_TABELA_IDB, 'readwrite');
            const loja = transacao.objectStore(NOME_TABELA_IDB);
            const pedido = loja.put(bytes, CHAVE_ARQUIVO);
            pedido.onsuccess = () => resolver();
            pedido.onerror = () => rejeitar(pedido.error);
        });
    }
    catch {
        // Caso o armazenamento esteja temporariamente indisponivel, mantem em memoria.
    }
}
/**
 * Cria o driver SQLite para Desktop/Web usando sql.js (WebAssembly)
 * e salva automaticamente cada alteracao no IndexedDB do navegador.
 */
export async function criarDriverWebSqlite() {
    const SQL = await initSqlJs({
        locateFile: () => '/sql-wasm.wasm',
    });
    const bytesSalvos = await carregarBytesSalvos();
    const banco = bytesSalvos ? new SQL.Database(bytesSalvos) : new SQL.Database();
    let emTransacao = false;
    const persistirSeNecessario = async () => {
        if (!emTransacao) {
            const bytesAtuais = banco.export();
            await salvarBytesNoNavegador(bytesAtuais);
        }
    };
    const executor = {
        exec: async (sql) => {
            banco.exec(sql);
            await persistirSeNecessario();
        },
        run: async (sql, parametros = []) => {
            banco.run(sql, parametros);
            const alteracoes = banco.getRowsModified();
            await persistirSeNecessario();
            return { changes: alteracoes };
        },
        all: async (sql, parametros = []) => {
            const comando = banco.prepare(sql);
            comando.bind(parametros);
            const linhas = [];
            while (comando.step()) {
                linhas.push(comando.getAsObject());
            }
            comando.free();
            return linhas;
        },
    };
    return {
        ...executor,
        transaction: async (funcao) => {
            emTransacao = true;
            banco.exec('BEGIN');
            try {
                const resultado = await funcao(executor);
                banco.exec('COMMIT');
                emTransacao = false;
                await salvarBytesNoNavegador(banco.export());
                return resultado;
            }
            catch (erro) {
                try {
                    banco.exec('ROLLBACK');
                }
                catch {
                    // Ignora se a transacao ja tiver sido encerrada
                }
                emTransacao = false;
                throw erro;
            }
        },
    };
}
