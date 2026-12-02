package br.com.receita.rtc.application;

public class MotorIndisponivelException extends RuntimeException {
    public MotorIndisponivelException(String motor, Throwable cause) { super("Motor indisponível: " + motor, cause); }
}
