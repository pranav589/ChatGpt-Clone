declare module 'react/jsx-runtime' {
  import * as React from 'react';
  export { Fragment, JSX } from 'react';

  export function jsx(
    type: React.ElementType,
    props: unknown,
    key?: React.Key,
  ): React.ReactElement;

  export function jsxs(
    type: React.ElementType,
    props: unknown,
    key?: React.Key,
  ): React.ReactElement;
}

declare module 'react/jsx-dev-runtime' {
  import * as React from 'react';
  export { Fragment, JSX } from 'react';

  export function jsxDEV(
    type: React.ElementType,
    props: unknown,
    key?: React.Key,
    isStaticChildren?: boolean,
    source?: {
      fileName?: string;
      lineNumber?: number;
      columnNumber?: number;
    },
    self?: unknown,
  ): React.ReactElement;
}
