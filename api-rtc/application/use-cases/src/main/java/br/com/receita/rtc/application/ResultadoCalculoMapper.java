package br.com.receita.rtc.application;

import br.com.receita.rtc.contracts.RespostaMotor;
import br.com.receita.rtc.contracts.v1.MetadadosCalculo;
import br.com.receita.rtc.contracts.v1.ResultadoRegular;
import br.com.receita.rtc.contracts.v1.ResultadoSimples;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Map;
import java.util.List;
import java.util.Set;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** Traduz metadados do contrato público sem recalcular ou reserializar o resultado fiscal. */
public final class ResultadoCalculoMapper {
    private static final Set<String> NAO_CALCULADOS = Set.of("NAO_CALCULADO", "NAO_IMPLEMENTADO", "INCONSISTENCIA_ENTRADA", "FALHA_TECNICA");
    private final ObjectMapper json;

    public ResultadoCalculoMapper(ObjectMapper json) { this.json = json; }

    public RespostaMotor mapear(RespostaMotor resposta, byte[] entrada, String regime, String modalidade) {
        if (resposta.status() < 200 || resposta.status() >= 300) return resposta;
        JsonNode request = json.readTree(entrada);
        JsonNode original = json.readTree(resposta.corpo());
        boolean simulado = false;
        boolean naoCalculado = false;
        JsonNode itens = original.path("objetos");
        if (itens.isArray()) for (JsonNode item : itens) {
            String estado = item.path("estadoItem").asText("");
            simulado |= "CALCULO_SIMULADO".equals(estado) || item.path("calculoSimulado").asBoolean(false);
            naoCalculado |= NAO_CALCULADOS.contains(estado);
        }
        String data = texto(request, "dhFatoGerador");
        if (data == null) data = texto(request, "dataHoraEmissao");
        if (data == null) data = texto(request, "data");
        var meta = new MetadadosCalculo(texto(request, "id"), data, regime, modalidade, simulado, naoCalculado,
                cabecalho(resposta.headers(), "x-warning-dados-simulados"),
                cabecalho(resposta.headers(), "x-calc-app-version"), cabecalho(resposta.headers(), "x-calc-db-version"));
        String bruto = new String(resposta.corpo(), StandardCharsets.UTF_8);
        Object contrato = "REGULAR".equals(regime) ? new ResultadoRegular(meta, bruto) : new ResultadoSimples(meta, bruto);
        return new RespostaMotor(resposta.status(), resposta.headers(), json.writeValueAsBytes(contrato));
    }

    private static String texto(JsonNode node, String campo) {
        JsonNode valor = node.path(campo);
        return valor.isMissingNode() || valor.isNull() ? null : valor.asText();
    }

    private static String cabecalho(Map<String, List<String>> headers, String nome) {
        return headers.entrySet().stream().filter(e -> e.getKey().toLowerCase(Locale.ROOT).equals(nome))
                .flatMap(e -> e.getValue().stream()).findFirst().orElse(null);
    }
}
