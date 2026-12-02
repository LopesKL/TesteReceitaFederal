package br.com.receita.rtc.contracts.v1;

/** Saúde do processo da API, sem inferir a disponibilidade dos motores. */
public record SaudeApi(String status, String escopo) {}
