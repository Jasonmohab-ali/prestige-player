import '@fontsource-variable/instrument-sans';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../src/styles.css';
import { App } from './App';
import './demo.css';

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
