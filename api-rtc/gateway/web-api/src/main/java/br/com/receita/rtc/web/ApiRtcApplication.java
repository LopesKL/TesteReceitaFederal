package br.com.receita.rtc.web;

import br.com.receita.rtc.adapters.HttpMotorAdapter;
import br.com.receita.rtc.application.EncaminharMotorHandler;
import br.com.receita.rtc.application.ConsultarCapacidadesHandler;
import br.com.receita.rtc.application.ResultadoCalculoMapper;
import tools.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;

@SpringBootApplication
public class ApiRtcApplication {
    public static void main(String[] args) { SpringApplication.run(ApiRtcApplication.class, args); }
    @Bean HttpMotorAdapter motorPort(@Value("${rtc.regular-url:http://localhost:8080/api}") String regular,
                              @Value("${rtc.simples-url:http://localhost:8082/api}") String simples) {
        return new HttpMotorAdapter(regular, simples);
    }
    @Bean EncaminharMotorHandler encaminharMotorHandler(HttpMotorAdapter adapter, ObjectMapper json) {
        return new EncaminharMotorHandler(adapter, adapter, adapter, adapter, adapter, adapter, new ResultadoCalculoMapper(json));
    }
    @Bean ConsultarCapacidadesHandler consultarCapacidadesHandler() { return new ConsultarCapacidadesHandler(); }
}
