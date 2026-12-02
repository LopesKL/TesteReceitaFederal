package br.com.receita.rtc.application;

import br.com.receita.rtc.contracts.RespostaMotor;
import br.com.receita.rtc.domain.ModalidadeSimples;
import br.com.receita.rtc.domain.ModalidadeRegular;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;
import static org.junit.jupiter.api.Assertions.assertEquals;

class EncaminharMotorHandlerTest {
    @Test void substituiSomenteLinksDeErroPreservandoPrecisao() {
        String original = "{\"type\":\"http://motor/calculadora/observabilidade/simples-nacional/erros?codigo=VSN-001\",\"valor\":12345678901234567890.0100,\"detalhe\":\"http://motor/calculadora/observabilidade/simples-nacional/erros?codigo=VSN-001\"}";
        MotorPort porta = (motor, metodo, caminho, query, tipo, corpo) -> new RespostaMotor(422, Map.of("content-type", List.of("application/json")), original.getBytes(StandardCharsets.UTF_8));
        RegimeRegularCalculatorPort regular = (modalidade, query, tipo, corpo) -> porta.executar("regular", "POST", "/regular", query, tipo, corpo);
        SimplesNacionalCalculatorPort simples = (modalidade, query, tipo, corpo) -> porta.executar("simples", "POST", "/simples", query, tipo, corpo);
        var resposta = new EncaminharMotorHandler(porta, regular, simples, (a,b,c,d) -> null, (a,b) -> null, (a,b,c,d) -> null, new ResultadoCalculoMapper(new ObjectMapper())).calcularSimples(ModalidadeSimples.CLASSICO, null, "application/json", null);
        assertEquals("{\"type\":\"/api/v1/erros/simples?codigo=VSN-001\",\"valor\":12345678901234567890.0100,\"detalhe\":\"http://motor/calculadora/observabilidade/simples-nacional/erros?codigo=VSN-001\"}", new String(resposta.corpo(), StandardCharsets.UTF_8));
        assertEquals(422, resposta.status());
    }
    @Test void normalizaOsDoisFormatosDeLinkDoRegularNaObservabilidade() {
        String original = "{\"erros\":[{\"type\":\"http://motor/api/calculadora/observabilidade/erros?codigo=REG-011\"},{\"type\":\"http://motor/calculadora/observabilidade/erros?codigo=CAL-999\"}],\"valor\":0.0100}";
        MotorPort porta = (motor, metodo, caminho, query, tipo, corpo) -> new RespostaMotor(200, Map.of("content-type", List.of("application/json")), original.getBytes(StandardCharsets.UTF_8));
        RegimeRegularCalculatorPort regular = (modalidade, query, tipo, corpo) -> porta.executar("regular", "POST", "/regular", query, tipo, corpo);
        SimplesNacionalCalculatorPort simples = (modalidade, query, tipo, corpo) -> porta.executar("simples", "POST", "/simples", query, tipo, corpo);
        var handler = new EncaminharMotorHandler(porta, regular, simples, (a,b,c,d) -> null, (a,b) -> null, (a,b,c,d) -> null, new ResultadoCalculoMapper(new ObjectMapper()));
        byte[] entrada = "{\"id\":\"op\"}".getBytes(StandardCharsets.UTF_8);
        String observado = new String(handler.calcularRegular(ModalidadeRegular.OBSERVABILIDADE, null, null, entrada).corpo(), StandardCharsets.UTF_8);
        org.junit.jupiter.api.Assertions.assertTrue(observado.contains("\"resultado\":{\"erros\":[{\"type\":\"/api/v1/erros/regular?codigo=REG-011\"},{\"type\":\"/api/v1/erros/regular?codigo=CAL-999\"}],\"valor\":0.0100}"), observado);
        String integral = new String(handler.calcularRegular(ModalidadeRegular.INTEGRAL, null, null, entrada).corpo(), StandardCharsets.UTF_8);
        org.junit.jupiter.api.Assertions.assertTrue(integral.contains("\"resultado\":" + original), integral);
    }
}
