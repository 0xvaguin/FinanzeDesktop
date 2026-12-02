import React, { useState } from 'react';
import { PIN_LENGTH, validatePin } from '../../domain/pin';
import { authService } from '../../services/authRuntime';
import { Button, Txt } from '../components';
import { space } from '../theme';
import { useTheme } from '../ThemeProvider';
import { PinDots, PinPad } from './PinPad';
const TITULOS = {
    atual: 'Digite o PIN atual',
    novo: 'Digite o novo PIN',
    confirmar: 'Confirme o novo PIN',
};
export function ChangePinModal({ visible, onClose, onChanged, }) {
    const { p } = useTheme();
    const [etapa, setEtapa] = useState('atual');
    const [pinAtual, setPinAtual] = useState('');
    const [pinNovo, setPinNovo] = useState('');
    const [valorDigitado, setValorDigitado] = useState('');
    const [erro, setErro] = useState(null);
    const [ocupado, setOcupado] = useState(false);
    if (!visible)
        return null;
    const limparEstado = () => {
        setEtapa('atual');
        setPinAtual('');
        setPinNovo('');
        setValorDigitado('');
        setErro(null);
        setOcupado(false);
    };
    const fechar = () => {
        limparEstado();
        onClose();
    };
    const aoDigitar = async (valor) => {
        setValorDigitado(valor);
        setErro(null);
        if (valor.length !== PIN_LENGTH)
            return;
        if (etapa === 'atual') {
            setPinAtual(valor);
            setValorDigitado('');
            setEtapa('novo');
            return;
        }
        if (etapa === 'novo') {
            const checagem = validatePin(valor);
            if (!checagem.ok) {
                setErro(checagem.message);
                setValorDigitado('');
                return;
            }
            setPinNovo(valor);
            setValorDigitado('');
            setEtapa('confirmar');
            return;
        }
        if (valor !== pinNovo) {
            setErro('Os PINs não conferem.');
            setValorDigitado('');
            setPinNovo('');
            setEtapa('novo');
            return;
        }
        setOcupado(true);
        const resultado = await authService.changePin(pinAtual, pinNovo);
        setOcupado(false);
        if (resultado.ok) {
            limparEstado();
            onChanged();
            return;
        }
        setValorDigitado('');
        setPinNovo('');
        setPinAtual('');
        setEtapa('atual');
        if ('reason' in resultado && resultado.reason === 'locked') {
            setErro('Muitas tentativas. Aguarde alguns instantes e tente de novo.');
        }
        else if ('reason' in resultado && resultado.reason === 'wrong') {
            setErro('PIN atual incorreto.');
        }
        else {
            setErro('message' in resultado ? resultado.message : 'Não foi possível alterar o PIN.');
        }
    };
    return (<div role="dialog" aria-modal="true" style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: p.bg,
            padding: space.xl,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: space.xl,
            zIndex: 1400,
        }}>
      <div style={{
            width: '100%',
            maxWidth: 380,
            display: 'flex',
            flexDirection: 'column',
            gap: space.xl,
        }}>
        <Txt variant="title" style={{ textAlign: 'center' }}>
          {TITULOS[etapa]}
        </Txt>
        <PinDots length={valorDigitado.length} error={!!erro}/>
        <div style={{ minHeight: 24 }} aria-live="polite">
          {erro ? (<Txt color={p.danger} style={{ textAlign: 'center' }}>
              {erro}
            </Txt>) : null}
        </div>
        <PinPad value={valorDigitado} onChange={aoDigitar} disabled={ocupado}/>
        <Button label="Cancelar" kind="secondary" onPress={fechar}/>
      </div>
    </div>);
}
