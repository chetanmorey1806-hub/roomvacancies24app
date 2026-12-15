import { useState } from 'react';
import { Autocomplete, Checkbox, FormControlLabel, FormHelperText, IconButton, InputAdornment, MenuItem, TextField } from '@mui/material';
import { Eye, EyeOff } from 'lucide-react';
import { Controller } from 'react-hook-form';

const rulesFor = (label, required, rules) => ({ ...(required && { validate: (v) => (v !== '' && v != null) || `${label} is required.` }), ...rules });

export function Field({ control, name, label, hint, required, rules, choices, emptyLabel, type, ...props }) {
  return (
    <Controller name={name} control={control} rules={rulesFor(label, required, rules)} render={({ field: { ref, value, ...field }, fieldState: { error } }) => (
      <TextField {...field} {...props} value={value ?? ''} inputRef={ref} label={label} type={type} select={Boolean(choices)} error={Boolean(error)} helperText={error?.message ?? hint}
        slotProps={{ ...(type === 'date' && { inputLabel: { shrink: true } }), ...(type === 'number' && { htmlInput: { min: 0, inputMode: 'decimal', step: 'any' } }), ...props.slotProps }}>
        {choices && emptyLabel && <MenuItem value="">{emptyLabel}</MenuItem>}
        {choices?.map((c) => <MenuItem key={c.value} value={c.value}>{c.label}</MenuItem>)}
      </TextField>
    )} />
  );
}

// Suggests known values but accepts anything typed.
export function Suggest({ control, name, label, hint, required, options, autoComplete }) {
  return (
    <Controller name={name} control={control} rules={rulesFor(label, required)} render={({ field: { ref, value, onChange, onBlur }, fieldState: { error } }) => (
      <Autocomplete freeSolo fullWidth options={options} inputValue={value ?? ''} value={null} onInputChange={(e, v, reason) => { if (reason !== 'reset' || e) onChange(v); }}
        onBlur={onBlur} renderInput={(params) => <TextField {...params} inputRef={ref} name={name} label={label} error={Boolean(error)} helperText={error?.message ?? hint} autoComplete={autoComplete} />} />
    )} />
  );
}

export function Password({ autoComplete = 'current-password', ...props }) {
  const [visible, setVisible] = useState(false);
  return (
    <Field {...props} type={visible ? 'text' : 'password'} autoComplete={autoComplete} slotProps={{ input: { endAdornment: (
      <InputAdornment position="end"><IconButton onClick={() => setVisible(!visible)} aria-label={visible ? 'Hide password' : 'Show password'} edge="end">{visible ? <EyeOff size={20} /> : <Eye size={20} />}</IconButton></InputAdornment>
    ) } }} />
  );
}

export function Check({ control, name, label, hint, rules }) {
  return (
    <Controller name={name} control={control} rules={rules} render={({ field: { value, ref, ...field }, fieldState: { error } }) => (
      <div>
        <FormControlLabel control={<Checkbox {...field} checked={Boolean(value)} slotProps={{ input: { ref } }} />} label={label} />
        {(error || hint) && <FormHelperText error={Boolean(error)} sx={{ ml: 4, mt: 0 }}>{error?.message ?? hint}</FormHelperText>}
      </div>
    )} />
  );
}

export const passwordRules = { validate: (v = '') => (v.length < 8 ? 'Use at least 8 characters.' : /[a-z]/i.test(v) && /\d/.test(v) ? true : 'Use at least one letter and one number.') };
export function Strength({ value = '' }) {
  if (!value) return null;
  const score = [value.length >= 8, value.length >= 12, /[a-z]/.test(value) && /[A-Z]/.test(value), /\d/.test(value), /[^a-z0-9]/i.test(value)].filter(Boolean).length;
  const [label, color] = value.length < 8 || score < 3 ? ['Weak', 'bg-danger'] : score < 5 ? ['Good', 'bg-warning'] : ['Strong', 'bg-success'];
  return (
    <div className="-mt-2 flex items-center gap-3 text-sm" aria-live="polite">
      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-line"><span className={`block h-full rounded-full ${color}`} style={{ width: `${score * 20}%` }} /></span>Password: {label}
    </div>
  );
}
