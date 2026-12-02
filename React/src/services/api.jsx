import axios from 'axios';
import { App } from 'antd';

const project = 'framework';

// Criar instância do axios
const Api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 30000,
});

const getErrorDescription = (value, fallback) => {
  if (typeof value === 'string' && value.trim()) return value;
  if (Array.isArray(value)) {
    const messages = value
      .map((item) => (typeof item === 'string' ? item : item?.message))
      .filter(Boolean);
    return messages.length > 0 ? messages.join(', ') : fallback;
  }
  return fallback;
};

// Interceptor de requisição - adiciona token automaticamente
Api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem(`${project}:token`);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Hook para notificações de exceção
export const useExceptionNotification = () => {
  const { notification } = App.useApp();

  const showError = (error, { redirectOnUnauthorized = true } = {}) => {
    if (error?.response) {
      const { status, data } = error.response;

      switch (status) {
        case 401:
          if (redirectOnUnauthorized) {
            localStorage.removeItem(`${project}:token`);
            localStorage.removeItem(`${project}:user`);
            localStorage.removeItem(`${project}:userRoles`);
            localStorage.removeItem(`${project}:userName`);
          }
          notification.error({
            message: redirectOnUnauthorized ? 'Sessão expirada' : 'Acesso não autorizado',
            description: redirectOnUnauthorized
              ? 'Entre novamente para continuar.'
              : 'Confira seu usuário e sua senha.',
            duration: 3,
          });
          if (redirectOnUnauthorized) {
            window.location.assign('/signIn');
          }
          break;

        case 400:
          // Erros de validação
          notification.error({
            message: 'Erro de Validação',
            description: getErrorDescription(data?.errors || data?.message, 'Revise os dados informados.'),
            duration: 5,
          });
          break;

        case 404:
          notification.error({
            message: 'Não Encontrado',
            description: 'O recurso solicitado não foi encontrado.',
            duration: 3,
          });
          break;

        case 500:
          notification.error({
            message: 'Erro do Servidor',
            description: 'Ocorreu um erro no servidor. Tente novamente mais tarde.',
            duration: 5,
          });
          break;

        default:
          notification.error({
            message: 'Erro',
            description: getErrorDescription(data?.message, 'Ocorreu um erro inesperado.'),
            duration: 5,
          });
      }
    } else if (error?.request) {
      notification.error({
        message: 'Erro de Conexão',
        description: 'Não foi possível conectar ao servidor. Verifique sua conexão.',
        duration: 5,
      });
    } else {
      notification.error({
        message: 'Erro',
        description: error?.message || 'Ocorreu um erro inesperado.',
        duration: 5,
      });
    }
  };

  return { showError };
};

// Interceptor de resposta - tratamento de erros
Api.interceptors.response.use(
  (response) => response,
  (error) => {
    // O tratamento de erro será feito no componente que chama a API
    // usando o hook useExceptionNotification
    return Promise.reject(error);
  }
);

export default Api;
