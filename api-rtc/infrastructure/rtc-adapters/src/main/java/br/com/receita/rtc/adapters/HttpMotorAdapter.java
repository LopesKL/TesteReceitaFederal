package br.com.receita.rtc.adapters;

import br.com.receita.rtc.application.MotorIndisponivelException;
import br.com.receita.rtc.application.MotorPort;
import br.com.receita.rtc.application.RegimeRegularCalculatorPort;
import br.com.receita.rtc.application.SimplesNacionalCalculatorPort;
import br.com.receita.rtc.application.BaseCalculatorPort;
import br.com.receita.rtc.application.TaxCatalogPort;
import br.com.receita.rtc.application.TaxXmlPort;
import br.com.receita.rtc.contracts.RespostaMotor;
import br.com.receita.rtc.domain.ModalidadeRegular;
import br.com.receita.rtc.domain.ModalidadeSimples;
import br.com.receita.rtc.domain.TipoBase;
import br.com.receita.rtc.domain.OperacaoXml;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Map;

public final class HttpMotorAdapter implements MotorPort, RegimeRegularCalculatorPort, SimplesNacionalCalculatorPort, BaseCalculatorPort, TaxCatalogPort, TaxXmlPort {
    private final Map<String, String> urls;
    private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build();
    public HttpMotorAdapter(String regular, String simples) { urls = Map.of("regular", regular.replaceAll("/$", ""), "simples", simples.replaceAll("/$", "")); }
    @Override public RespostaMotor calcularRegular(ModalidadeRegular modalidade, String query, String contentType, byte[] corpo) {
        String caminho = switch (modalidade) {
            case INTEGRAL -> "/calculadora/regime-geral";
            case OBSERVABILIDADE -> "/calculadora/observabilidade/regime-geral";
        };
        return executar("regular", "POST", caminho, query, contentType, corpo);
    }
    @Override public RespostaMotor calcularSimples(ModalidadeSimples modalidade, String query, String contentType, byte[] corpo) {
        String caminho = switch (modalidade) {
            case CLASSICO -> "/calculadora/observabilidade/simples-nacional";
            case NAO_ASSISTIDO -> "/calculadora/observabilidade/simples-nacional/nao-assistido";
        };
        return executar("simples", "POST", caminho, query, contentType, corpo);
    }
    @Override public RespostaMotor calcularBase(TipoBase tipo, String query, String contentType, byte[] corpo) {
        String recurso = switch (tipo) {
            case NFE_NFCE -> "base-calculo-unificada";
            case NFSE -> "base-calculo-unificada-nfse";
            case IS_MERCADORIAS -> "is-mercadorias";
            case CBS_IBS_MERCADORIAS -> "cbs-ibs-mercadorias";
        };
        return executar("regular", "POST", "/calculadora/base-calculo/" + recurso, query, contentType, corpo);
    }
    @Override public RespostaMotor consultarCatalogo(String caminho, String query) {
        if (caminho == null || !caminho.matches("/[A-Za-z0-9_/-]+") || caminho.contains("//")) throw new IllegalArgumentException("Caminho de catálogo inválido");
        return executar("regular", "GET", "/calculadora/dados-abertos" + caminho, query, null, null);
    }
    @Override public RespostaMotor executarXml(OperacaoXml operacao, String query, String contentType, byte[] corpo) {
        String recurso = switch (operacao) {
            case GERAR, TIPOS_GERACAO -> "generate";
            case VALIDAR, TIPOS_VALIDACAO -> "validate";
        };
        String metodo = switch (operacao) {
            case GERAR, VALIDAR -> "POST";
            case TIPOS_GERACAO, TIPOS_VALIDACAO -> "GET";
        };
        return executar("regular", metodo, "/calculadora/xml/" + recurso, query, contentType, corpo);
    }
    @Override public RespostaMotor executar(String motor, String metodo, String caminho, String query, String contentType, byte[] corpo) {
        String base = urls.get(motor);
        if (base == null || !caminho.startsWith("/") || caminho.startsWith("//")) throw new IllegalArgumentException("Destino inválido");
        URI uri = URI.create(base + caminho + (query == null || query.isEmpty() ? "" : "?" + query));
        HttpRequest.Builder request = HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(30));
        if (contentType != null && !contentType.isBlank()) request.header("Content-Type", contentType);
        request.method(metodo, corpo == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofByteArray(corpo));
        try {
            var response = client.send(request.build(), HttpResponse.BodyHandlers.ofByteArray());
            return new RespostaMotor(response.statusCode(), response.headers().map(), response.body());
        } catch (InterruptedException e) { Thread.currentThread().interrupt(); throw new MotorIndisponivelException(motor, e); }
          catch (IOException e) { throw new MotorIndisponivelException(motor, e); }
    }
}
