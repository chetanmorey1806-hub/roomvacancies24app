import { useCallback, useEffect, useState } from 'react';

// Loads data and ignores answers that arrive after the inputs have changed.
export function useLoad(load, deps = []) {
  const [state, setState] = useState({ loading: true });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    setState((s) => ({ data: s.data, loading: true }));
    load().then((data) => current && setState({ data, loading: false }), (error) => current && setState({ error, loading: false }));
    return () => { current = false; };
  }, [...deps, attempt]);
  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const setData = useCallback((update) => setState((s) => ({ ...s, data: update(s.data) })), []);
  return { ...state, reload, setData };
}
