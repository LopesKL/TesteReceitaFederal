package br.com.receita.rtc.contracts.v1;

import com.fasterxml.jackson.annotation.JsonRawValue;

/** Resultado versionado do regime regular; o JSON técnico conserva os decimais originais. */
public record ResultadoRegular(MetadadosCalculo metadados, @JsonRawValue String resultado) {}
