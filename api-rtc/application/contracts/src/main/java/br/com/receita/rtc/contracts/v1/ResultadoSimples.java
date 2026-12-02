package br.com.receita.rtc.contracts.v1;

import com.fasterxml.jackson.annotation.JsonRawValue;

/** Resultado versionado do Simples, com seus próprios estados e totais. */
public record ResultadoSimples(MetadadosCalculo metadados, @JsonRawValue String resultado) {}
