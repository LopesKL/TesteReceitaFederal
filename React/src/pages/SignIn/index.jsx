import { useState } from 'react';
import { Button, Form } from 'antd';
import { ArrowRightOutlined } from '@ant-design/icons';
import { Navigate, useNavigate } from 'react-router';
import { useAuth, isMockAuthEnabled } from '@hooks';
import { TextInput, PasswordInput } from '@components/inputs';
import { useExceptionNotification } from '@services/api';
import { LoadingSpinner } from '@components/UI';

const SignIn = () => {
  const navigate = useNavigate();
  const { signIn, isAuthenticated, loading: authLoading } = useAuth();
  const [loading, setLoading] = useState(false);
  const { showError } = useExceptionNotification();

  const handleSubmit = async (values) => {
    setLoading(true);
    try {
      const result = await signIn(values);
      if (result.success) {
        navigate('/', { replace: true });
      } else {
        showError(result.error, { redirectOnUnauthorized: false });
      }
    } catch (error) {
      showError(error);
    } finally {
      setLoading(false);
    }
  };

  if (authLoading) {
    return (
      <main className="signin-loading">
        <LoadingSpinner size={32} />
      </main>
    );
  }

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  return (
    <main className="signin-page">
      <section className="signin-panel" aria-label="Sobre o framework">
        <div className="signin-brand">
          <div className="app-brand">
            <span className="app-brand-mark" aria-hidden="true">bp</span>
            <span className="app-brand-copy">
              <span className="app-brand-name">Base de pessoas</span>
              <span className="app-brand-caption">Framework de interface</span>
            </span>
          </div>
        </div>

        <div className="signin-panel-copy">
          <span className="signin-panel-kicker">Acesso ao framework</span>
          <h1 className="signin-panel-title">O cuidado começa na estrutura.</h1>
          <p className="signin-panel-description">
            Um espaço para organizar formulários, cadastros e componentes que
            tornam cada etapa mais clara.
          </p>
        </div>

        <div className="signin-panel-footer">Framework base-pessoa</div>
      </section>

      <section className="signin-form-side" aria-labelledby="signin-title">
        <div className="signin-form-wrap">
          <div className="signin-form-heading">
            <h1 id="signin-title">Entrar</h1>
            <p>Use suas credenciais para continuar.</p>
          </div>

          <Form layout="vertical" onFinish={handleSubmit} requiredMark={false}>
            <TextInput
              name="username"
              label="Usuário"
              autoComplete="username"
              placeholder="Digite seu usuário"
              rules={[{ required: true, message: 'Informe seu usuário.' }]}
            />
            <PasswordInput
              name="password"
              label="Senha"
              autoComplete="current-password"
              placeholder="Digite sua senha"
              rules={[{ required: true, message: 'Informe sua senha.' }]}
            />
            <Button
              className="signin-submit"
              type="primary"
              block
              htmlType="submit"
              loading={loading}
              icon={<ArrowRightOutlined />}
              iconPlacement="end"
            >
              Acessar
            </Button>
          </Form>

          {isMockAuthEnabled && (
            <div className="signin-demo-note">
              <strong>Acesso local de demonstração</strong>
              Usuário: admin &nbsp;·&nbsp; Senha: admin123
            </div>
          )}

          <div className="signin-version">Autenticação segura para sua equipe</div>
        </div>
      </section>
    </main>
  );
};

export default SignIn;
