import * as React from 'react/jsx-dev-runtime';
import { translate } from './jsx-runtime.js';

export const { Fragment } = React;
export const jsxDEV = (type, props, ...rest) => React.jsxDEV(type, translate(props), ...rest);
