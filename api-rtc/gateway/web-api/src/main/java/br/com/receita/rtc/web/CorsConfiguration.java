package br.com.receita.rtc.web;

import java.util.Arrays;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** CORS desativado por padrão; origens específicas devem ser configuradas. */
@Configuration
public class CorsConfiguration implements WebMvcConfigurer {
    private final String[] origins;

    public CorsConfiguration(@Value("${rtc.cors.allowed-origins:}") String allowedOrigins) {
        this.origins = Arrays.stream(allowedOrigins.split(","))
                .map(String::trim).filter(origin -> !origin.isEmpty()).toArray(String[]::new);
        if (Arrays.stream(origins).anyMatch(origin -> origin.equals("*"))) {
            throw new IllegalArgumentException("Configure origens CORS explícitas; curinga não é aceito.");
        }
    }

    @Override public void addCorsMappings(CorsRegistry registry) {
        if (origins.length == 0) return;
        registry.addMapping("/api/v1/**")
                .allowedOrigins(origins)
                .allowedMethods("GET", "POST", "OPTIONS")
                .allowedHeaders("Accept", "Content-Type", "X-Correlation-ID")
                .exposedHeaders("X-Correlation-ID", "X-Warning-Dados-Simulados", "X-Calc-App-Version", "X-Calc-DB-Version")
                .allowCredentials(false)
                .maxAge(3600);
    }
}
