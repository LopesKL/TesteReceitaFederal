package br.com.receita.rtc.adapters;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class HttpMotorAdapterTest {
    @Test void preservaCorpoStatusQueryECabecalhos() throws Exception {
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/api/calculo", exchange -> {
            assertEquals("data=2027-01-01", exchange.getRequestURI().getRawQuery());
            assertEquals("{\"valor\":0.1000}", new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            exchange.getResponseHeaders().add("x-warning-dados-simulados", "1");
            byte[] response = "{\"valor\":0.1000}".getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(200, response.length);
            try (var out = exchange.getResponseBody()) { out.write(response); }
        });
        server.start();
        try {
            String url = "http://127.0.0.1:" + server.getAddress().getPort() + "/api";
            var result = new HttpMotorAdapter(url, url).executar("regular", "POST", "/calculo", "data=2027-01-01", "application/json", "{\"valor\":0.1000}".getBytes(StandardCharsets.UTF_8));
            assertEquals(200, result.status());
            assertEquals("{\"valor\":0.1000}", new String(result.corpo(), StandardCharsets.UTF_8));
            assertEquals("1", result.headers().get("x-warning-dados-simulados").get(0));
        } finally { server.stop(0); }
    }
}
