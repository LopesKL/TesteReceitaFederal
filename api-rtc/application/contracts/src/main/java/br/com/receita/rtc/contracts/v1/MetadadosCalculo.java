package br.com.receita.rtc.contracts.v1;

import com.fasterxml.jackson.annotation.JsonInclude;

/** Metadados comuns, sem substituir os estados e os totais do motor. */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record MetadadosCalculo(String id, String dataFatoGerador, String regime, String modalidade,
                               boolean simulado, boolean contemItensNaoCalculados,
                               String avisoDadosSimulados, String versaoMotor, String versaoBase) {}
