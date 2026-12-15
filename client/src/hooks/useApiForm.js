import { useState } from 'react';
import { useForm } from 'react-hook-form';

// react-hook-form plus server errors: shown beside the field when it has one, otherwise as `failure`.
export function useApiForm(options) {
  const form = useForm(options);
  const [failure, setFailure] = useState('');
  const send = (action) => form.handleSubmit(async (values) => {
    setFailure('');
    try {
      await action(values);
    } catch (err) {
      if (err.field && err.field in form.getValues()) form.setError(err.field, { message: err.message }, { shouldFocus: true });
      else setFailure(err.message);
    }
  });
  return { ...form, send, failure, setFailure, busy: form.formState.isSubmitting };
}
