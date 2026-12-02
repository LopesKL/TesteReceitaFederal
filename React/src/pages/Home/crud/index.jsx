import { useCallback, useRef, useState } from 'react';
import { App, Button, Form, Input, Modal, Select, Space, Tag } from 'antd';
import { DeleteOutlined, EditOutlined, PlusOutlined, TableOutlined } from '@ant-design/icons';
import { Card } from '@components/Layout';
import { PaginatedTable } from '@components/Data';

const createInitialRecords = () => Array.from({ length: 50 }, (_, index) => ({
  id: index + 1,
  nome: `Pessoa ${String(index + 1).padStart(2, '0')}`,
  email: `pessoa${index + 1}@exemplo.com`,
  status: index % 2 === 0 ? 'Ativo' : 'Inativo',
}));

const columns = [
  { title: 'ID', dataIndex: 'id', key: 'id', sorter: true, width: 76 },
  { title: 'Nome', dataIndex: 'nome', key: 'nome', sorter: true },
  { title: 'E-mail', dataIndex: 'email', key: 'email', sorter: true },
  {
    title: 'Status',
    dataIndex: 'status',
    key: 'status',
    render: (status) => <Tag color={status === 'Ativo' ? 'green' : 'default'}>{status}</Tag>,
  },
];

const CrudPage = () => {
  const tableRef = useRef(null);
  const [form] = Form.useForm();
  const [records, setRecords] = useState(createInitialRecords);
  const [editingRecord, setEditingRecord] = useState(null);
  const [saving, setSaving] = useState(false);
  const { message, modal } = App.useApp();

  const fetchData = useCallback(async (page, pageSize, sorterField, sortOrder) => {
    await new Promise((resolve) => setTimeout(resolve, 220));

    const sortedRecords = [...records];
    if (sorterField) {
      const direction = sortOrder === 'desc' ? -1 : 1;
      sortedRecords.sort((left, right) => {
        const leftValue = left[sorterField];
        const rightValue = right[sorterField];
        const comparison = typeof leftValue === 'string'
          ? leftValue.localeCompare(rightValue, 'pt-BR', { sensitivity: 'base' })
          : leftValue > rightValue ? 1 : leftValue < rightValue ? -1 : 0;
        return comparison * direction;
      });
    }

    const start = (page - 1) * pageSize;
    return {
      data: sortedRecords.slice(start, start + pageSize),
      total: records.length,
    };
  }, [records]);

  const handleCreate = () => {
    form.resetFields();
    setEditingRecord({ id: null });
  };

  const handleEdit = (record) => {
    form.setFieldsValue(record);
    setEditingRecord(record);
  };

  const handleDelete = (record) => {
    modal.confirm({
      title: 'Excluir cadastro?',
      content: `${record.nome} será removido desta demonstração.`,
      okText: 'Excluir',
      cancelText: 'Cancelar',
      okButtonProps: { danger: true },
      onOk: () => {
        setRecords((currentRecords) => currentRecords.filter((item) => item.id !== record.id));
        message.success('Cadastro excluído.');
      },
    });
  };

  const handleSave = async () => {
    let values;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }

    setSaving(true);
    if (editingRecord.id) {
      setRecords((currentRecords) => currentRecords.map((record) => (
        record.id === editingRecord.id ? { ...record, ...values } : record
      )));
      message.success('Cadastro atualizado.');
    } else {
      setRecords((currentRecords) => [
        { ...values, id: Math.max(0, ...currentRecords.map((record) => record.id)) + 1 },
        ...currentRecords,
      ]);
      message.success('Cadastro criado.');
    }
    setSaving(false);
    setEditingRecord(null);
  };

  const actions = [
    { key: 'edit', label: 'Editar', icon: <EditOutlined />, onClick: handleEdit },
    { key: 'delete', label: 'Excluir', icon: <DeleteOutlined />, danger: true, onClick: handleDelete },
  ];

  return (
    <>
      <Card
        icon={<TableOutlined />}
        title="Cadastros de demonstração"
        description="Edite ou remova registros locais para explorar a tabela paginada."
        extra={(
          <Space wrap>
            <Button onClick={() => tableRef.current?.refresh()}>Atualizar tabela</Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={handleCreate}>
              Novo cadastro
            </Button>
          </Space>
        )}
      >
        <PaginatedTable
          ref={tableRef}
          fetchData={fetchData}
          columns={columns}
          actions={actions}
          initialPageSize={10}
        />
      </Card>

      <Modal
        title={editingRecord?.id ? 'Editar cadastro' : 'Novo cadastro'}
        open={Boolean(editingRecord)}
        onCancel={() => setEditingRecord(null)}
        onOk={handleSave}
        confirmLoading={saving}
        forceRender
        okText={editingRecord?.id ? 'Salvar alterações' : 'Criar cadastro'}
        cancelText="Cancelar"
      >
        <Form form={form} layout="vertical" initialValues={{ status: 'Ativo' }}>
          <Form.Item
            label="Nome"
            name="nome"
            rules={[{ required: true, whitespace: true, message: 'Informe o nome.' }]}
          >
            <Input autoFocus placeholder="Nome completo" />
          </Form.Item>
          <Form.Item
            label="E-mail"
            name="email"
            rules={[
              { required: true, message: 'Informe o e-mail.' },
              { type: 'email', message: 'Informe um e-mail válido.' },
            ]}
          >
            <Input type="email" placeholder="nome@exemplo.com" />
          </Form.Item>
          <Form.Item label="Status" name="status" rules={[{ required: true }]}>
            <Select
              options={[
                { value: 'Ativo', label: 'Ativo' },
                { value: 'Inativo', label: 'Inativo' },
              ]}
            />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
};

export default CrudPage;
