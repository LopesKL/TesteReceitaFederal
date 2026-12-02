import { useRef, useState } from 'react';
import { Input } from 'antd';

const applyMask = (value, mask) => {
  if (!value || !mask) return '';

  const cleanValue = value.replace(/\D/g, '');
  if (!cleanValue) return '';

  let maskedValue = '';
  let valueIndex = 0;

  for (const character of mask) {
    if (valueIndex >= cleanValue.length) break;

    if (character === '9') {
      maskedValue += cleanValue[valueIndex];
      valueIndex += 1;
    } else {
      maskedValue += character;
    }
  }

  return maskedValue;
};

const BaseMaskedInput = ({ mask, value, onChange, onBlur, ...props }) => {
  const [uncontrolledValue, setUncontrolledValue] = useState('');
  const inputRef = useRef(null);
  const cursorPositionRef = useRef(0);
  const currentValue = value === undefined ? uncontrolledValue : String(value ?? '');
  const maskedValue = applyMask(currentValue, mask);

  const handleChange = (event) => {
    const inputValue = event.target.value;
    const cursorPosition = event.target.selectionStart ?? inputValue.length;
    const nextValue = applyMask(inputValue, mask);

    if (nextValue === maskedValue) return;

    if (value === undefined) {
      setUncontrolledValue(nextValue);
    }

    if (onChange) {
      onChange({
        ...event,
        target: {
          ...event.target,
          value: nextValue,
        },
      });
    }

    const position = Math.min(
      Math.max(0, cursorPosition + nextValue.length - maskedValue.length),
      nextValue.length,
    );
    cursorPositionRef.current = position;

    requestAnimationFrame(() => {
      const inputElement = inputRef.current?.input;
      if (inputElement && typeof inputElement.setSelectionRange === 'function') {
        inputElement.setSelectionRange(cursorPositionRef.current, cursorPositionRef.current);
      }
    });
  };

  return (
    <Input
      {...props}
      ref={inputRef}
      value={maskedValue}
      onChange={handleChange}
      onBlur={onBlur}
    />
  );
};

export default BaseMaskedInput;
