import type { ColinApi } from '../shared/api';

declare global {
  interface Window {
    colintv: ColinApi;
  }
}

declare module 'react' {
  // Erlaubt dynamische CSS Custom Properties (z. B. Fortschritt) ohne Type Assertion.
  interface CSSProperties {
    [key: `--${string}`]: string | number | undefined;
  }
}

export {};
