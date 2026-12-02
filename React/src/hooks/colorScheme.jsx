import { createContext, useContext } from 'react';

export const ColorSchemeContext = createContext(null);

export function useColorScheme() {
  const context = useContext(ColorSchemeContext);
  if (!context) throw new Error('useColorScheme deve ser usado dentro de ColorSchemeContext.');
  return context;
}
