import { useRef, useState } from 'react';
import { App, Button, Col, Form, Input, Row, Select, Switch } from 'antd';
import { BuildOutlined, CodeOutlined, CopyOutlined, DeleteOutlined, EyeOutlined, PlusOutlined } from '@ant-design/icons';
import { Card } from '@components/Layout';
import { DynamicForm } from '@components/Data';

const fieldTypeOptions = [
  { value: 'text', label: 'Texto' },
  { value: 'textarea', label: 'Texto longo' },
  { value: 'email', label: 'E-mail' },
  { value: 'number', label: 'Número' },
  { value: 'date', label: 'Data' },
];

const initialValues = {
  title: 'Cadastro de pessoa',
  description: 'Informe os dados básicos para criar um cadastro.',
  columns: 2,
  fields: [
    { id: 'nome', label: 'Nome completo', type: 'text', required: true },
    { id: 'email', label: 'E-mail', type: 'email', required: true },
  ],
};

const FormBuilderPage = () => {
  const [form] = Form.useForm();
  const previewRef = useRef(null);
  const [generated, setGenerated] = useState(null);
  const { message } = App.useApp();

  const handleGenerate = (values) => {
    if (!values.fields?.length) {
      message.error('Adicione pelo menos um campo.');
      return;
    }

    const identifiers = values.fields.map((field) => field.id.trim().toLocaleLowerCase('pt-BR'));
    if (new Set(identifiers).size !== identifiers.length) {
      message.error('Cada campo precisa ter um identificador diferente.');
      return;
    }

    const result = {
      title: values.title.trim(),
      description: values.description?.trim() || '',
      formConfig: [
        {
          columns: Number(values.columns),
          questions: values.fields.map((field) => ({
            id: field.id.trim(),
            label: field.label.trim(),
            type: field.type,
            required: Boolean(field.required),
          })),
        },
      ],
    };

    setGenerated(result);
    message.success('Pré-visualização atualizada.');
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(generated, null, 2));
      message.success('Configuração copiada.');
    } catch {
      message.error('Não foi possível copiar a configuração.');
    }
  };

  return (
    <div className="builder-page">
      <Card
        icon={<BuildOutlined />}
        title="Construtor de formulários"
        description="Defina os campos e gere uma configuração pronta para usar no DynamicForm."
      >
        <Form
          form={form}
          layout="vertical"
          initialValues={initialValues}
          onFinish={handleGenerate}
          requiredMark={false}
        >
          <Row gutter={16}>
            <Col xs={24} md={15}>
              <Form.Item
                label="Nome do formulário"
                name="title"
                rules={[{ required: true, whitespace: true, message: 'Informe um nome.' }]}
              >
                <Input placeholder="Ex.: Cadastro de pessoa" />
              </Form.Item>
            </Col>
            <Col xs={24} md={9}>
              <Form.Item label="Colunas no formulário" name="columns" rules={[{ required: true }]}>
                <Select
                  options={[
                    { value: 1, label: 'Uma coluna' },
                    { value: 2, label: 'Duas colunas' },
                    { value: 3, label: 'Três colunas' },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item label="Descrição" name="description">
                <Input.TextArea rows={2} placeholder="Explique o objetivo do formulário" />
              </Form.Item>
            </Col>
          </Row>

          <Form.List name="fields">
            {(fields, { add, remove }) => (
              <div className="builder-fields">
                <div className="builder-fields-heading">
                  <div>
                    <h2>Campos</h2>
                    <p>Escolha o tipo e indique quais informações são obrigatórias.</p>
                  </div>
                  <Button
                    icon={<PlusOutlined />}
                    onClick={() => add({
                      id: `campo_${fields.length + 1}`,
                      label: '',
                      type: 'text',
                      required: false,
                    })}
                  >
                    Adicionar campo
                  </Button>
                </div>

                <div className="builder-fields-list">
                  {fields.map(({ key, name, ...restField }, index) => (
                    <div className="builder-field-row" key={key}>
                      <Form.Item
                        {...restField}
                        label="Identificador"
                        name={[name, 'id']}
                        rules={[
                          { required: true, whitespace: true, message: 'Informe um identificador.' },
                          { pattern: /^[a-zA-Z][\w-]*$/, message: 'Use letras, números, _ ou -.' },
                        ]}
                      >
                        <Input placeholder="nome" />
                      </Form.Item>
                      <Form.Item
                        {...restField}
                        label="Rótulo"
                        name={[name, 'label']}
                        rules={[{ required: true, whitespace: true, message: 'Informe um rótulo.' }]}
                      >
                        <Input placeholder="Nome completo" />
                      </Form.Item>
                      <Form.Item
                        {...restField}
                        label="Tipo"
                        name={[name, 'type']}
                        rules={[{ required: true }]}
                      >
                        <Select options={fieldTypeOptions} />
                      </Form.Item>
                      <Form.Item
                        {...restField}
                        className="builder-required-item"
                        label="Obrigatório"
                        name={[name, 'required']}
                        valuePropName="checked"
                      >
                        <Switch aria-label={`Campo ${index + 1} obrigatório`} />
                      </Form.Item>
                      <Button
                        className="builder-remove-field"
                        type="text"
                        danger
                        icon={<DeleteOutlined />}
                        aria-label={`Remover campo ${index + 1}`}
                        onClick={() => remove(name)}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Form.List>

          <Button className="builder-generate" type="primary" htmlType="submit">
            Gerar pré-visualização
          </Button>
        </Form>
      </Card>

      {generated && (
        <Row className="builder-output" gutter={[16, 16]}>
          <Col xs={24} xl={14}>
            <Card
              icon={<EyeOutlined />}
              title={generated.title}
              description={generated.description}
            >
              <DynamicForm
                ref={previewRef}
                formConfig={generated.formConfig}
                onSubmit={() => message.success('Validação do formulário concluída.')}
              />
              <Button type="primary" onClick={() => previewRef.current?.submit()}>
                Validar pré-visualização
              </Button>
            </Card>
          </Col>
          <Col xs={24} xl={10}>
            <Card
              icon={<CodeOutlined />}
              title="Configuração gerada"
              extra={(
                <Button icon={<CopyOutlined />} onClick={handleCopy}>
                  Copiar
                </Button>
              )}
            >
              <pre className="builder-json">{JSON.stringify(generated, null, 2)}</pre>
            </Card>
          </Col>
        </Row>
      )}
    </div>
  );
};

export default FormBuilderPage;
