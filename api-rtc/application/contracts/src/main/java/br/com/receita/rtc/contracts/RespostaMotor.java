package br.com.receita.rtc.contracts;

import java.util.List;
import java.util.Map;

/** Corpo em bytes para preservar decimais, XML e erros originais do motor. */
public record RespostaMotor(int status, Map<String, List<String>> headers, byte[] corpo) {}
