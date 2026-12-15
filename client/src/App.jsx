import { useMemo } from 'react';
import { StyledEngineProvider, ThemeProvider } from '@mui/material/styles';
import { MotionConfig } from 'framer-motion';
import { BrowserRouter } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { LiveProvider } from './context/LiveContext';
import AppRoutes from './routes/AppRoutes';
import { LookProvider, useLook } from './context/LookContext';
import { makeTheme } from './theme';

function Themed() {
  const { dark } = useLook();
  const theme = useMemo(() => makeTheme(dark), [dark]);
  return (
    <StyledEngineProvider enableCssLayer>
      <ThemeProvider theme={theme}>
        <MotionConfig reducedMotion="user">
          <BrowserRouter><AppProvider><LiveProvider><AppRoutes /></LiveProvider></AppProvider></BrowserRouter>
        </MotionConfig>
      </ThemeProvider>
    </StyledEngineProvider>
  );
}

export default function App() {
  return <LookProvider><Themed /></LookProvider>;
}
