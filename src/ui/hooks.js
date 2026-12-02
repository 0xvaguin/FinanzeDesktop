import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../state/AppProvider';
/** Carrega dados do repositorio e recarrega quando houver qualquer alteracao. */
export function useRepoData(carregar, dependencias) {
    const { revision } = useApp();
    const [estado, setEstado] = useState({
        data: null,
        loading: true,
        error: null,
    });
    const [contadorRecarga, setContadorRecarga] = useState(0);
    const sequencia = useRef(0);
    const funcaoCarregarRef = useRef(carregar);
    funcaoCarregarRef.current = carregar;
    useEffect(() => {
        const execucaoAtual = ++sequencia.current;
        setEstado((atual) => ({ ...atual, loading: true, error: null }));
        funcaoCarregarRef.current().then((dados) => {
            if (execucaoAtual === sequencia.current) {
                setEstado({ data: dados, loading: false, error: null });
            }
        }, (erro) => {
            if (execucaoAtual === sequencia.current) {
                const mensagem = erro instanceof Error ? erro.message : 'Erro ao carregar.';
                setEstado({ data: null, loading: false, error: mensagem });
            }
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [revision, contadorRecarga, ...dependencias]);
    const reload = useCallback(() => setContadorRecarga((n) => n + 1), []);
    return { ...estado, reload };
}
