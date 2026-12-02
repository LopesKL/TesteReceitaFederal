package br.com.receita.rtc.application;

import br.com.receita.rtc.contracts.RespostaMotor;
import br.com.receita.rtc.domain.ModalidadeRegular;
import br.com.receita.rtc.domain.ModalidadeSimples;
import br.com.receita.rtc.domain.TipoBase;
import br.com.receita.rtc.domain.OperacaoXml;
import java.nio.charset.StandardCharsets;
import java.util.regex.Pattern;

/** Caso de uso compartilhado para operações cujo contrato fiscal é mantido pelo motor. */
public final class EncaminharMotorHandler {
    private static final Pattern TIPO_ERRO_SIMPLES = Pattern.compile("(\\\"type\\\"\\s*:\\s*\\\")https?://[^\\\"\\\\\\s]+/calculadora/observabilidade/simples-nacional/erros\\?codigo=(VSN-[0-9]+)(\\\")");
    private static final Pattern TIPO_ERRO_REGULAR = Pattern.compile("(\\\"type\\\"\\s*:\\s*\\\")https?://[^\\\"\\\\\\s]+/(?:api/)?calculadora/observabilidade/erros\\?codigo=([A-Z]+-[0-9]+)(\\\")");
    private final MotorPort porta;
    private final RegimeRegularCalculatorPort regular;
    private final SimplesNacionalCalculatorPort simples;
    private final BaseCalculatorPort bases;
    private final TaxCatalogPort catalogos;
    private final TaxXmlPort xml;
    private final ResultadoCalculoMapper resultadoMapper;
    public EncaminharMotorHandler(MotorPort porta, RegimeRegularCalculatorPort regular, SimplesNacionalCalculatorPort simples,
                                  BaseCalculatorPort bases, TaxCatalogPort catalogos, TaxXmlPort xml, ResultadoCalculoMapper resultadoMapper) {
        this.porta = porta;
        this.regular = regular;
        this.simples = simples;
        this.bases = bases;
        this.catalogos = catalogos;
        this.xml = xml;
        this.resultadoMapper = resultadoMapper;
    }
    public RespostaMotor calcularRegular(ModalidadeRegular modalidade, String query, String contentType, byte[] corpo) {
        RespostaMotor resposta = regular.calcularRegular(modalidade, query, contentType, corpo);
        resposta = modalidade == ModalidadeRegular.OBSERVABILIDADE
                ? normalizarLinks(resposta, TIPO_ERRO_REGULAR, "regular") : resposta;
        return resultadoMapper.mapear(resposta, corpo, "REGULAR", modalidade.name());
    }
    public RespostaMotor calcularSimples(ModalidadeSimples modalidade, String query, String contentType, byte[] corpo) {
        RespostaMotor resposta = normalizarLinks(simples.calcularSimples(modalidade, query, contentType, corpo), TIPO_ERRO_SIMPLES, "simples");
        return resultadoMapper.mapear(resposta, corpo, "SIMPLES", modalidade.name());
    }
    public RespostaMotor calcularBase(TipoBase tipo, String query, String contentType, byte[] corpo) {
        return bases.calcularBase(tipo, query, contentType, corpo);
    }
    public RespostaMotor consultarCatalogo(String caminho, String query) {
        return catalogos.consultarCatalogo(caminho, query);
    }
    public RespostaMotor executarXml(OperacaoXml operacao, String query, String contentType, byte[] corpo) {
        return xml.executarXml(operacao, query, contentType, corpo);
    }
    public RespostaMotor executar(String motor, String metodo, String caminho, String query, String contentType, byte[] corpo) {
        return porta.executar(motor, metodo, caminho, query, contentType, corpo);
    }
    private RespostaMotor normalizarLinks(RespostaMotor resposta, Pattern padrao, String regime) {
        // Os links de erro do motor apontam para uma rota interna. Reescrevemos
        // apenas esse campo, sem desserializar números ou modificar o restante.
        boolean json = resposta.headers().entrySet().stream()
                .filter(e -> e.getKey().equalsIgnoreCase("content-type"))
                .flatMap(e -> e.getValue().stream()).anyMatch(v -> v.toLowerCase(java.util.Locale.ROOT).contains("json"));
        if (!json || resposta.corpo() == null) return resposta;
        String original = new String(resposta.corpo(), StandardCharsets.UTF_8);
        String adaptado = padrao.matcher(original).replaceAll("$1/api/v1/erros/" + regime + "?codigo=$2$3");
        if (adaptado.equals(original)) return resposta;
        return new RespostaMotor(resposta.status(), resposta.headers(), adaptado.getBytes(StandardCharsets.UTF_8));
    }
}
