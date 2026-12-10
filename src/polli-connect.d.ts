import type React from 'react';

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'polli-connect': React.DetailedHTMLProps<
        React.HTMLAttributes<HTMLElement> & {
          'app-key'?: string;
          budget?: string;
          expiry?: string;
        },
        HTMLElement
      >;
    }
  }
}

export {};
