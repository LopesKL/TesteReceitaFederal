package br.com.receita.rtc.application;

import br.com.receita.rtc.contracts.RespostaMotor;
import br.com.receita.rtc.domain.TipoBase;

public interface BaseCalculatorPort {
    RespostaMotor calcularBase(TipoBase tipo, String query, String contentType, byte[] corpo);
}
