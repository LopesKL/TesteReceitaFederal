package br.com.receita.rtc.contracts.v1;

import java.util.List;

public record CapacidadesApi(String versaoApi, String integracao, List<String> motores,
                             List<String> funcionalidades, List<String> limitacoes,
                             boolean disponibilidadeMotoresVerificada, List<CapacidadeApi> detalhes) {}
