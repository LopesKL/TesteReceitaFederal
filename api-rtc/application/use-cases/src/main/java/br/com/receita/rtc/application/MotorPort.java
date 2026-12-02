package br.com.receita.rtc.application;

import br.com.receita.rtc.contracts.RespostaMotor;

public interface MotorPort {
    RespostaMotor executar(String motor, String metodo, String caminho, String query, String contentType, byte[] corpo);
}
