import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './app/App';
import { DisplayProvider } from './app/display';
import '@fontsource-variable/archivo/wdth.css';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <DisplayProvider>
        <App />
      </DisplayProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
