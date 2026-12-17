import { createTheme } from '@mui/material/styles';

export const makeTheme = (dark) => createTheme({
  palette: dark ? {
    mode: 'dark', primary: { main: '#6AA9FF', dark: '#8FC0FB', contrastText: '#06142E' }, secondary: { main: '#C9DCFB', contrastText: '#06142E' },
    success: { main: '#4ADE80' }, warning: { main: '#FBBF24' }, error: { main: '#F87171' },
    text: { primary: '#E4ECFA', secondary: '#A3B4D3' }, background: { default: '#0B1426', paper: '#131F36' }, divider: '#2A3D5F',
  } : {
    primary: { main: '#075BC8', dark: '#082B70' },
    secondary: { main: '#082B70' },
    success: { main: '#16A34A' },
    warning: { main: '#F59E0B' },
    error: { main: '#DC2626' },
    text: { primary: '#14264B', secondary: '#4D5F85' },
    background: { default: '#F7FAFF' },
  },
  breakpoints: { values: { xs: 0, sm: 640, md: 768, lg: 1024, xl: 1280 } }, // the same steps as Tailwind
  shape: { borderRadius: 12 },
  typography: { fontFamily: "'Figtree Variable', 'Noto Sans Devanagari', 'Nirmala UI', system-ui, sans-serif", button: { textTransform: 'none', fontWeight: 700, fontSize: '1rem' } },
  components: {
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: { minHeight: 44, paddingInline: 20, transition: 'transform .2s cubic-bezier(.2,.7,.2,1), box-shadow .2s, background-color .2s', '&:active': { transform: 'scale(.97)' } },
        contained: { '&:hover': { transform: 'translateY(-2px)', boxShadow: '0 10px 22px -8px rgb(7 91 200 / .55)' }, '&.Mui-disabled': { transform: 'none' } },
        containedPrimary: dark ? {} : { backgroundImage: 'linear-gradient(135deg, #0a6ae6, #075bc8 55%, #0a4fb0)' },
        sizeSmall: { minHeight: 38, paddingInline: 14, fontSize: '.95rem' },
      },
    },
    MuiIconButton: { styleOverrides: { root: { transition: 'transform .2s, background-color .2s', '&:hover': { transform: 'scale(1.08)' } } } },
    MuiTextField: { defaultProps: { fullWidth: true } },
    MuiDialog: { defaultProps: { fullWidth: true, maxWidth: 'xs' }, styleOverrides: { paper: { borderRadius: 20, backgroundImage: 'none', '@media (max-width: 600px)': { margin: 16, width: 'calc(100% - 32px)', maxHeight: 'calc(100% - 32px)' } } } },
    MuiPaper: { styleOverrides: { root: { backgroundImage: 'none' } } },
    MuiMenu: { styleOverrides: { paper: { borderRadius: 16, marginTop: 6, border: '1px solid var(--color-line)' }, list: { padding: 6 } } },
    MuiMenuItem: { styleOverrides: { root: { borderRadius: 10, minHeight: 42 } } },
    MuiChip: { styleOverrides: { root: { fontWeight: 600, borderRadius: 10 }, colorDefault: { '&.MuiChip-filled': { backgroundColor: 'var(--color-sky)', color: 'var(--color-ink)' } } } },
    MuiOutlinedInput: { styleOverrides: { root: { backgroundColor: 'var(--color-card)' }, notchedOutline: { borderColor: 'var(--color-line)' } } },
    MuiTabs: { styleOverrides: { indicator: { height: 3, borderRadius: 3 } } },
  },
});
