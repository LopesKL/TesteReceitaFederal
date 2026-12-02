package br.com.receita.rtc.application;

import br.com.receita.rtc.contracts.RespostaMotor;

/** Consulta a dados abertos com o caminho relativo ao catálogo validado pelo gateway. */
public interface TaxCatalogPort {
    RespostaMotor consultarCatalogo(String caminho, String query);
}
