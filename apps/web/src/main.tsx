import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { SessionProvider } from './auth/SessionContext';
import { OnlineStatusProvider } from './auth/OnlineStatusContext';
import { OfflineDraftProvider } from './data/OfflineDraftContext';
import { LanguageProvider, ThemedConfig } from './i18n/LanguageContext';
import './styles/tokens.css';
import './styles/app.css';

function Root() {
  return (
    <LanguageProvider>
      <ThemedConfig>
        <OnlineStatusProvider>
          <OfflineDraftProvider>
            <SessionProvider>
              <App />
            </SessionProvider>
          </OfflineDraftProvider>
        </OnlineStatusProvider>
      </ThemedConfig>
    </LanguageProvider>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><Root /></React.StrictMode>);
