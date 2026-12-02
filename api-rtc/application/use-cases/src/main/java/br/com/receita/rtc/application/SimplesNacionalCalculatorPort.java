package br.com.receita.rtc.application;

import br.com.receita.rtc.contracts.RespostaMotor;
import br.com.receita.rtc.domain.ModalidadeSimples;

/** Porta independente do transporte para os cálculos do Simples Nacional. */
public interface SimplesNacionalCalculatorPort {
    RespostaMotor calcularSimples(ModalidadeSimples modalidade, String query, String contentType, byte[] corpo);
}
