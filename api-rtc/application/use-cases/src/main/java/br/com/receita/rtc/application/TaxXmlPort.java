package br.com.receita.rtc.application;

import br.com.receita.rtc.contracts.RespostaMotor;
import br.com.receita.rtc.domain.OperacaoXml;

public interface TaxXmlPort {
    RespostaMotor executarXml(OperacaoXml operacao, String query, String contentType, byte[] corpo);
}
