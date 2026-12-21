import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource-variable/jetbrains-mono';
import './gaya.css';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { mulaiSinkron } from './lib/sinkron';

mulaiSinkron();
createRoot(document.getElementById('root')!).render(<App />);

if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js');
