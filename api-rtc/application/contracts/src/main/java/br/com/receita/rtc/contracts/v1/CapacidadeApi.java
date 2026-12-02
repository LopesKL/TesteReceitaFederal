package br.com.receita.rtc.contracts.v1;

import java.util.List;

/** Capacidade exposta ou explicitamente não entregue pela API. */
public record CapacidadeApi(String codigo, StatusCapacidade status, List<String> motores,
                            List<String> rotas, String descricao) {}
