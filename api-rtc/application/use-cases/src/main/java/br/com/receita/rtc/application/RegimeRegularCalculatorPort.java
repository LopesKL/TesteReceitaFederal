package br.com.receita.rtc.application;

import br.com.receita.rtc.contracts.RespostaMotor;
import br.com.receita.rtc.domain.ModalidadeRegular;

/** Porta independente do transporte para os cálculos do regime regular. */
public interface RegimeRegularCalculatorPort {
    RespostaMotor calcularRegular(ModalidadeRegular modalidade, String query, String contentType, byte[] corpo);
}
