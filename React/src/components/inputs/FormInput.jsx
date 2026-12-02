import { createElement } from 'react';
import { Form } from 'antd';

const formItemPropNames = new Set([
  'colon',
  'dependencies',
  'extra',
  'getValueFromEvent',
  'hasFeedback',
  'help',
  'hidden',
  'htmlFor',
  'initialValue',
  'labelAlign',
  'labelCol',
  'layout',
  'messageVariables',
  'normalize',
  'noStyle',
  'preserve',
  'required',
  'shouldUpdate',
  'trigger',
  'validateDebounce',
  'validateFirst',
  'validateStatus',
  'validateTrigger',
  'tooltip',
  'wrapperCol',
]);

/** Mantém o controle Ant Design e centraliza a integração com Form.Item. */
export function FormInput({
  component: Control,
  name,
  label,
  rules,
  valuePropName,
  formItemProps = {},
  children,
  ...props
}) {
  const controlProps = {};
  const forwardedFormItemProps = {};

  Object.entries(props).forEach(([key, value]) => {
    if (formItemPropNames.has(key)) forwardedFormItemProps[key] = value;
    else controlProps[key] = value;
  });

  const control = children === undefined
    ? createElement(Control, controlProps)
    : createElement(Control, controlProps, children);

  return (
    <Form.Item
      {...forwardedFormItemProps}
      {...formItemProps}
      name={name}
      label={label}
      rules={rules}
      valuePropName={valuePropName}
    >
      {control}
    </Form.Item>
  );
}
