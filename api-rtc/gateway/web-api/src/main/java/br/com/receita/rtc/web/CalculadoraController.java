package br.com.receita.rtc.web;

import br.com.receita.rtc.application.MotorIndisponivelException;
import br.com.receita.rtc.application.EncaminharMotorHandler;
import br.com.receita.rtc.application.ConsultarCapacidadesHandler;
import br.com.receita.rtc.contracts.RespostaMotor;
import br.com.receita.rtc.contracts.v1.CapacidadesApi;
import br.com.receita.rtc.contracts.v1.ErroApi;
import br.com.receita.rtc.contracts.v1.SaudeApi;
import br.com.receita.rtc.contracts.v1.VersaoMotor;
import br.com.receita.rtc.contracts.v1.VersoesApi;
import br.com.receita.rtc.domain.ModalidadeRegular;
import br.com.receita.rtc.domain.ModalidadeSimples;
import br.com.receita.rtc.domain.TipoBase;
import br.com.receita.rtc.domain.OperacaoXml;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.Map;
import tools.jackson.databind.ObjectMapper;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/** Integração inicial: contratos tributários ainda são os dos motores oficiais. */
@RestController
@RequestMapping("/api/v1")
public class CalculadoraController {
    private final EncaminharMotorHandler motor;
    private final ConsultarCapacidadesHandler capacidades;
    private final ObjectMapper json;
    public CalculadoraController(EncaminharMotorHandler motor, ConsultarCapacidadesHandler capacidades, ObjectMapper json) { this.motor = motor; this.capacidades = capacidades; this.json = json; }

    private ResponseEntity<byte[]> chamar(String origem, String metodo, String caminho, HttpServletRequest request, byte[] corpo) {
        return responder(motor.executar(origem, metodo, caminho, request.getQueryString(), request.getContentType(), corpo));
    }
    private ResponseEntity<byte[]> responder(RespostaMotor r) {
        HttpHeaders headers = new HttpHeaders();
        r.headers().forEach((nome, valores) -> {
            String n = nome.toLowerCase(java.util.Locale.ROOT);
            if (List.of("content-type", "cache-control", "etag", "last-modified", "vary", "retry-after").contains(n)
                    || n.startsWith("x-warning-") || n.startsWith("x-calc-") || n.startsWith("x-vers") || n.startsWith("x-version")) headers.put(nome, valores);
        });
        return ResponseEntity.status(r.status()).headers(headers).body(r.corpo());
    }

    @PostMapping(value = "/calculos/regime-regular", consumes = "application/json")
    public ResponseEntity<byte[]> regular(@RequestBody byte[] corpo, HttpServletRequest r) { return responder(motor.calcularRegular(ModalidadeRegular.INTEGRAL, r.getQueryString(), r.getContentType(), corpo)); }
    @PostMapping(value = "/calculos/regime-regular/observabilidade", consumes = "application/json")
    public ResponseEntity<byte[]> observabilidade(@RequestBody byte[] corpo, HttpServletRequest r) { return responder(motor.calcularRegular(ModalidadeRegular.OBSERVABILIDADE, r.getQueryString(), r.getContentType(), corpo)); }
    @PostMapping(value = "/calculos/simples-nacional", consumes = "application/json")
    public ResponseEntity<byte[]> simples(@RequestBody byte[] corpo, HttpServletRequest r) { return responder(motor.calcularSimples(ModalidadeSimples.CLASSICO, r.getQueryString(), r.getContentType(), corpo)); }
    @PostMapping(value = "/calculos/simples-nacional/nao-assistido", consumes = "application/json")
    public ResponseEntity<byte[]> simplesNaoAssistido(@RequestBody byte[] corpo, HttpServletRequest r) { return responder(motor.calcularSimples(ModalidadeSimples.NAO_ASSISTIDO, r.getQueryString(), r.getContentType(), corpo)); }
    @PostMapping(value = "/calculos/pedagio", consumes = "application/json")
    public ResponseEntity<byte[]> pedagio(@RequestBody byte[] corpo, HttpServletRequest r) { return chamar("regular", "POST", "/calculadora/pedagio", r, corpo); }
    @PostMapping(value = "/bases/{tipo}", consumes = "application/json")
    public ResponseEntity<byte[]> base(@PathVariable String tipo, @RequestBody byte[] corpo, HttpServletRequest r) {
        TipoBase destino = Map.of("nfe-nfce", TipoBase.NFE_NFCE, "nfse", TipoBase.NFSE, "is-mercadorias", TipoBase.IS_MERCADORIAS, "cbs-ibs-mercadorias", TipoBase.CBS_IBS_MERCADORIAS).get(tipo);
        if (destino == null) return ResponseEntity.notFound().build();
        return responder(motor.calcularBase(destino, r.getQueryString(), r.getContentType(), corpo));
    }
    @GetMapping("/catalogos/{tipo}")
    public ResponseEntity<byte[]> catalogo(@PathVariable String tipo, HttpServletRequest r) {
        String destino = Map.of("cst", "situacoes-tributarias/cbs-ibs", "cst-is", "situacoes-tributarias/imposto-seletivo", "classificacoes", "classificacoes-tributarias/cbs-ibs", "ncm", "ncm", "nbs", "nbs", "fundamentacoes", "fundamentacoes-legais", "aliquota-uniao", "aliquota-uniao", "aliquota-uf", "aliquota-uf", "aliquota-municipio", "aliquota-municipio", "ufs", "ufs").get(tipo);
        if (destino == null) return ResponseEntity.notFound().build();
        return responder(motor.consultarCatalogo("/" + destino, r.getQueryString()));
    }
    @GetMapping("/catalogos/dados-abertos/{*caminho}")
    public ResponseEntity<byte[]> dadosAbertos(@PathVariable String caminho, HttpServletRequest r) {
        // Aceita apenas rotas declaradas no controlador oficial e segmentos simples.
        if (!caminho.matches("/(?:ufs(?:/municipios)?|situacoes-tributarias/(?:cbs-ibs|imposto-seletivo|is)|classificacoes-tributarias(?:/[A-Za-z0-9_-]+){0,3}|ncm(?:/vigentes)?|nbs(?:/lista)?|nbs-aplicaveis|fundamentacoes-legais|aliquota-(?:uniao|uf|municipio)|dfe/grupos|versao|redutores-compra-governamental|transferencias-(?:cbs|ibs)|nomenclatura/[A-Za-z0-9_-]+/[A-Za-z0-9_-]+|ator/grupos)")) return ResponseEntity.notFound().build();
        return responder(motor.consultarCatalogo(caminho, r.getQueryString()));
    }
    @GetMapping("/nfse/{tipo}")
    public ResponseEntity<byte[]> dadosNfse(@PathVariable String tipo, HttpServletRequest r) {
        if (!List.of("local-operacao", "indicador-operacao", "locais-fornecimento", "locais-incidencia", "situacoes-classificacoes-tributarias").contains(tipo)) return ResponseEntity.notFound().build();
        return chamar("regular", "GET", "/calculadora/nfse/" + tipo, r, null);
    }
    @PostMapping(value = "/nfse/{tipo}", consumes = "application/json")
    public ResponseEntity<byte[]> operacaoNfse(@PathVariable String tipo, @RequestBody byte[] corpo, HttpServletRequest r) {
        String destino = Map.of("base-calculo", "base-calculo", "validar-indicador-operacao", "indicador-operacao/validate").get(tipo);
        if (destino == null) return ResponseEntity.notFound().build();
        return chamar("regular", "POST", "/calculadora/nfse/" + destino, r, corpo);
    }
    @GetMapping("/meta/versoes/{origem}")
    public ResponseEntity<byte[]> versao(@PathVariable String origem, HttpServletRequest r) {
        if (!List.of("regular", "simples").contains(origem)) return ResponseEntity.notFound().build();
        return chamar(origem, "GET", origem.equals("regular") ? "/calculadora/dados-abertos/versao" : "/versao", r, null);
    }
    @GetMapping("/meta/versoes/{origem}/status")
    public ResponseEntity<byte[]> statusVersao(@PathVariable String origem, HttpServletRequest r) {
        if (!List.of("regular", "simples").contains(origem)) return ResponseEntity.notFound().build();
        return chamar(origem, "GET", "/versao/status", r, null);
    }
    @GetMapping("/meta/versoes") public VersoesApi versoes() {
        return new VersoesApi("0.1.0-SNAPSHOT", versaoMotor("regular", "/calculadora/dados-abertos/versao"), versaoMotor("simples", "/versao"));
    }
    private VersaoMotor versaoMotor(String origem, String caminho) {
        try {
            RespostaMotor resposta = motor.executar(origem, "GET", caminho, null, null, null);
            if (resposta.status() < 200 || resposta.status() >= 300) return new VersaoMotor(false, resposta.status(), null, null);
            return new VersaoMotor(true, resposta.status(), json.readTree(resposta.corpo()), null);
        } catch (MotorIndisponivelException e) { return new VersaoMotor(false, null, null, null); }
          catch (RuntimeException e) { return new VersaoMotor(false, null, null, "Resposta de versão inválida"); }
    }
    @GetMapping({"/simples/atividades", "/simples/atividades/{codigo}"})
    public ResponseEntity<byte[]> atividades(@PathVariable(required = false) String codigo, HttpServletRequest r) {
        if (codigo != null && !codigo.matches("[A-Za-z0-9_-]+")) return ResponseEntity.badRequest().build();
        return chamar("simples", "GET", "/calculadora/simples-nacional/atividades" + (codigo == null ? "" : "/" + codigo), r, null);
    }
    @GetMapping("/erros/{origem}")
    public ResponseEntity<byte[]> erros(@PathVariable String origem, HttpServletRequest r) {
        if (!List.of("regular", "simples").contains(origem)) return ResponseEntity.notFound().build();
        return chamar(origem, "GET", origem.equals("regular") ? "/calculadora/observabilidade/erros" : "/calculadora/observabilidade/simples-nacional/erros", r, null);
    }
    @PostMapping(value = "/documentos/xml/gerar", consumes = "application/json")
    public ResponseEntity<byte[]> gerarXml(@RequestBody byte[] corpo, HttpServletRequest r) { return responder(motor.executarXml(OperacaoXml.GERAR, r.getQueryString(), r.getContentType(), corpo)); }
    @PostMapping(value = "/documentos/xml/validar", consumes = {"application/xml", "text/xml"})
    public ResponseEntity<byte[]> validarXml(@RequestBody byte[] corpo, HttpServletRequest r) { return responder(motor.executarXml(OperacaoXml.VALIDAR, r.getQueryString(), r.getContentType(), corpo)); }
    @GetMapping("/documentos/xml/tipos/{operacao}")
    public ResponseEntity<byte[]> tiposXml(@PathVariable String operacao, HttpServletRequest r) {
        if (!List.of("gerar", "validar").contains(operacao)) return ResponseEntity.notFound().build();
        return responder(motor.executarXml(operacao.equals("gerar") ? OperacaoXml.TIPOS_GERACAO : OperacaoXml.TIPOS_VALIDACAO, r.getQueryString(), null, null));
    }
    @GetMapping("/health") public SaudeApi health() { return new SaudeApi("UP", "api; motores não verificados"); }
    @GetMapping("/meta/capacidades") public CapacidadesApi capacidades() {
        return capacidades.executar();
    }
    @ExceptionHandler(MotorIndisponivelException.class)
    public ResponseEntity<ErroApi> indisponivel(MotorIndisponivelException e) { return ResponseEntity.status(503).body(new ErroApi("MOTOR_INDISPONIVEL", e.getMessage())); }
}
