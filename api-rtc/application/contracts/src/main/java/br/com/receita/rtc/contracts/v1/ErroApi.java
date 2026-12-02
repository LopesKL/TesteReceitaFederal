package br.com.receita.rtc.contracts.v1;

/** Erro criado pela API, distinto dos erros retornados pelos motores. */
public record ErroApi(String codigo, String mensagem) {}
