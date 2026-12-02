package br.com.receita.rtc.contracts.v1;

import com.fasterxml.jackson.annotation.JsonInclude;

/** Disponibilidade e resposta de versão do motor consultado. */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record VersaoMotor(boolean disponivel, Integer statusHttp, Object dados, String erro) {}
