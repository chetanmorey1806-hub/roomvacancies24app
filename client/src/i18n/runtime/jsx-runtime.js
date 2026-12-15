import * as React from 'react/jsx-runtime';
import { language, t } from '../index.js';

export const { Fragment } = React;
const TEXT = ['label', 'title', 'placeholder', 'aria-label', 'alt', 'hint', 'lead', 'confirm', 'button', 'emptyLabel', 'helperText'];
export function translate(props) {
  if (language === 'en' || !props || props.translate === 'no') return props;
  let next = props;
  const set = (key, value) => { if (value !== props[key]) { if (next === props) next = { ...props }; next[key] = value; } };
  for (const key of TEXT) if (typeof props[key] === 'string') set(key, t(props[key]));
  if (typeof props.children === 'string') set('children', t(props.children));
  else if (Array.isArray(props.children) && props.children.some((c) => typeof c === 'string')) set('children', props.children.map(t));
  return next;
}
export const jsx = (type, props, key) => React.jsx(type, translate(props), key);
export const jsxs = (type, props, key) => React.jsxs(type, translate(props), key);
