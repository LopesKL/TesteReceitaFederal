import { createContext, useContext, useState } from 'react';
import Api from '@services/api';

const project = 'framework';
const sessionKeys = ['token', 'user', 'userRoles', 'userName'];

export const isMockAuthEnabled = import.meta.env.DEV && import.meta.env.VITE_USE_MOCK_AUTH === 'true';

const MOCK_USERS = {
  admin: {
    username: 'admin',
    password: 'admin123',
    user: {
      id: 1,
      name: 'Administrador',
      email: 'admin@example.com',
      username: 'admin',
    },
    roles: ['Admin'],
    accessToken: `mock-token-admin-${Date.now()}`,
  },
  user: {
    username: 'user',
    password: 'user123',
    user: {
      id: 2,
      name: 'Usuário',
      email: 'user@example.com',
      username: 'user',
    },
    roles: ['User'],
    accessToken: `mock-token-user-${Date.now()}`,
  },
  teste: {
    username: 'teste',
    password: 'teste123',
    user: {
      id: 3,
      name: 'Usuário de Teste',
      email: 'teste@example.com',
      username: 'teste',
    },
    roles: ['User', 'Admin'],
    accessToken: `mock-token-teste-${Date.now()}`,
  },
};

const AuthContext = createContext(null);

const normalizeRoles = (value) => (Array.isArray(value) ? value : value ? [value] : []);

const clearStoredSession = () => {
  try {
    sessionKeys.forEach((key) => localStorage.removeItem(`${project}:${key}`));
  } catch {
    // A sessão em memória ainda pode ser encerrada se o armazenamento estiver indisponível.
  }
};

const readStoredSession = () => {
  try {
    const token = localStorage.getItem(`${project}:token`);
    const storedUser = localStorage.getItem(`${project}:user`);

    if (!token && !storedUser) {
      return { user: null, roles: [], token: null };
    }

    if (!token || !storedUser) {
      throw new Error('Dados de sessão incompletos.');
    }

    const user = JSON.parse(storedUser);
    if (!user || typeof user !== 'object' || Array.isArray(user)) {
      throw new Error('Dados de usuário inválidos.');
    }

    return {
      user,
      roles: normalizeRoles(JSON.parse(localStorage.getItem(`${project}:userRoles`) || '[]')),
      token,
    };
  } catch {
    clearStoredSession();

    return { user: null, roles: [], token: null };
  }
};

export const AuthProvider = ({ children }) => {
  const [session, setSession] = useState(readStoredSession);

  const signIn = async ({ username, password }) => {
    try {
      let accessToken;
      let userData;
      let userRoles;

      if (isMockAuthEnabled) {
        const mockUser = Object.values(MOCK_USERS).find(
          (candidate) => candidate.username === username && candidate.password === password,
        );

        await new Promise((resolve) => setTimeout(resolve, 350));

        if (!mockUser) {
          return {
            success: false,
            error: {
              response: {
                status: 401,
                data: { message: 'Usuário ou senha inválidos' },
              },
            },
          };
        }

        accessToken = mockUser.accessToken;
        userData = mockUser.user;
        userRoles = mockUser.roles;
      } else {
        const response = await Api.post('/auth/login', { username, password });
        accessToken = response.data.accessToken;
        userData = response.data.user;
        userRoles = response.data.roles;
      }

      if (!accessToken || !userData) {
        throw new Error('A resposta do servidor não contém os dados de acesso esperados.');
      }

      const roles = normalizeRoles(userRoles);
      localStorage.setItem(`${project}:token`, accessToken);
      localStorage.setItem(`${project}:user`, JSON.stringify(userData));
      localStorage.setItem(`${project}:userRoles`, JSON.stringify(roles));
      localStorage.setItem(`${project}:userName`, userData.name || username);
      setSession({ user: userData, roles, token: accessToken });

      return { success: true };
    } catch (error) {
      return { success: false, error };
    }
  };

  const signOut = () => {
    clearStoredSession();
    setSession({ user: null, roles: [], token: null });
  };

  const value = {
    user: session.user,
    roles: session.roles,
    token: session.token,
    loading: false,
    signIn,
    signOut,
    isAuthenticated: Boolean(session.token && session.user),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth deve ser usado dentro de um AuthProvider');
  }
  return context;
};
