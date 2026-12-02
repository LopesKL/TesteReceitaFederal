package br.com.receita.rtc.application;

import br.com.receita.rtc.contracts.v1.CapacidadeApi;
import br.com.receita.rtc.contracts.v1.CapacidadesApi;
import br.com.receita.rtc.contracts.v1.StatusCapacidade;
import java.util.List;

/** Catálogo de implementação; não presume que os serviços externos estejam disponíveis. */
public final class ConsultarCapacidadesHandler {
    public CapacidadesApi executar() {
        return new CapacidadesApi("0.1.0-SNAPSHOT", "Motores oficiais HTTP", List.of("regular", "simples"),
            List.of("calculos", "bases", "catalogos", "atividades", "xml", "erros", "nfse", "pedagio"),
            List.of("A disponibilidade dos tratamentos depende do motor e da base vigentes", "Simples: alíquota efetiva não é calculada a partir do RBT12", "XML não é autorização fiscal", "PDF DANFSe e apuração estão fora do escopo"), false,
            List.of(
                new CapacidadeApi("CALCULO_REGULAR", StatusCapacidade.DISPONIVEL, List.of("regular"), List.of("/api/v1/calculos/regime-regular", "/api/v1/calculos/regime-regular/observabilidade"), "O resultado por item pode indicar cálculo simulado, inconsistência ou tratamento não implementado."),
                new CapacidadeApi("CALCULO_SIMPLES", StatusCapacidade.DISPONIVEL, List.of("simples"), List.of("/api/v1/calculos/simples-nacional", "/api/v1/calculos/simples-nacional/nao-assistido"), "O contrato clássico é obsoleto; a opção pelo regime regular pode resultar em SOMENTE_RECEITA."),
                new CapacidadeApi("BASES", StatusCapacidade.DISPONIVEL, List.of("regular"), List.of("/api/v1/bases/nfe-nfce", "/api/v1/bases/nfse", "/api/v1/bases/cbs-ibs-mercadorias", "/api/v1/bases/is-mercadorias"), "Avisos e campos ignorados por vigência são retornados pelo motor."),
                new CapacidadeApi("CATALOGOS", StatusCapacidade.DISPONIVEL, List.of("regular", "simples"), List.of("/api/v1/catalogos/dados-abertos/ncm", "/api/v1/catalogos/dados-abertos/situacoes-tributarias/cbs-ibs", "/api/v1/simples/atividades"), "Exemplos de rotas; há outros catálogos no OpenAPI. Consultas sujeitas à vigência e aos filtros oficiais; NCM não determina cClassTrib automaticamente."),
                new CapacidadeApi("XML", StatusCapacidade.DISPONIVEL, List.of("regular"), List.of("/api/v1/documentos/xml/gerar", "/api/v1/documentos/xml/validar", "/api/v1/documentos/xml/tipos/gerar", "/api/v1/documentos/xml/tipos/validar"), "Os tipos aceitos devem ser consultados no motor; gerar ou validar XML não autoriza documento fiscal."),
                new CapacidadeApi("ALIQUOTA_EFETIVA_RBT12", StatusCapacidade.FORA_ESCOPO, List.of(), List.of(), "O cálculo de alíquota efetiva pelo RBT12 cabe ao PGDAS-D e não é feito pelos motores locais."),
                new CapacidadeApi("INTEGRACAO_PGDAS_D", StatusCapacidade.PLANEJADO, List.of(), List.of(), "A integração consta do roadmap do motor do Simples; não está disponível nesta API."),
                new CapacidadeApi("AUTORIZACAO_DFE", StatusCapacidade.FORA_ESCOPO, List.of(), List.of(), "A calculadora não transmite nem autoriza documentos fiscais."),
                new CapacidadeApi("APURACAO_ASSISTIDA", StatusCapacidade.FORA_ESCOPO, List.of(), List.of(), "Os motores locais não executam a apuração assistida do período."),
                new CapacidadeApi("PDF_DANFSE", StatusCapacidade.FORA_ESCOPO, List.of(), List.of(), "O gerador oficial está em outro componente que não integra esta entrega.")
            ));
    }
}
