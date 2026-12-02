package br.com.receita.rtc.application;

import br.com.receita.rtc.contracts.RespostaMotor;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;
import static org.junit.jupiter.api.Assertions.*;

class ResultadoCalculoMapperTest {
    private final ResultadoCalculoMapper mapper = new ResultadoCalculoMapper(new ObjectMapper());

    @Test void preservaJsonDecimalEExtraiSomenteIndicadoresObservados() {
        String corpo = "{\"objetos\":[{\"estadoItem\":\"CALCULO_SIMULADO\",\"valor\":12345678901234567890.0100},{\"estadoItem\":\"NAO_IMPLEMENTADO\"}]}";
        var original = new RespostaMotor(200, Map.of("X-CALC-APP-VERSION", List.of("1.7.3"), "x-warning-dados-simulados", List.of("1")), corpo.getBytes(StandardCharsets.UTF_8));
        var saida = mapper.mapear(original, "{\"id\":\"op-1\",\"dhFatoGerador\":\"2027-01-01T10:00:00-03:00\"}".getBytes(StandardCharsets.UTF_8), "REGULAR", "OBSERVABILIDADE");
        String texto = new String(saida.corpo(), StandardCharsets.UTF_8);
        assertTrue(texto.contains("\"resultado\":" + corpo), texto);
        assertTrue(texto.contains("\"id\":\"op-1\""), texto);
        assertTrue(texto.contains("\"simulado\":true"), texto);
        assertTrue(texto.contains("\"contemItensNaoCalculados\":true"), texto);
        assertTrue(texto.contains("\"versaoMotor\":\"1.7.3\""), texto);
    }

    @Test void naoAlteraRespostasDeErroDoMotor() {
        var erro = new RespostaMotor(422, Map.of(), "{\"erro\":true}".getBytes(StandardCharsets.UTF_8));
        assertSame(erro, mapper.mapear(erro, null, "SIMPLES", "NAO_ASSISTIDO"));
    }
}
