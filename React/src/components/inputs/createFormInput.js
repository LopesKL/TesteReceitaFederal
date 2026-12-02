import { createElement } from 'react';
import { FormInput } from './FormInput';

export function createFormInput(component, defaults = {}) {
  function FormBoundInput(props) {
    return createElement(FormInput, { component, ...defaults, ...props });
  }

  FormBoundInput.displayName = `${component.displayName || component.name || 'Input'}FormField`;
  return FormBoundInput;
}
