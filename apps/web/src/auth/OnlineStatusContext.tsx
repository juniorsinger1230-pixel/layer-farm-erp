import { createContext, useContext, useEffect, useMemo, useState } from 'react';

type OnlineStatusContextValue = { isOnline: boolean; wasOffline: boolean; clearOfflineFlag: () => void };

const OnlineStatusContext = createContext<OnlineStatusContextValue | null>(null);

export function OnlineStatusProvider({ children }: { children: React.ReactNode }): React.ReactElement {
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [wasOffline, setWasOffline] = useState(false);

  useEffect(() => {
    const handleOnline = (): void => {
      setIsOnline(true);
      setWasOffline(true);
    };
    const handleOffline = (): void => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const value = useMemo<OnlineStatusContextValue>(
    () => ({ isOnline, wasOffline, clearOfflineFlag: () => setWasOffline(false) }),
    [isOnline, wasOffline],
  );

  return <OnlineStatusContext.Provider value={value}>{children}</OnlineStatusContext.Provider>;
}

export function useOnlineStatus(): OnlineStatusContextValue {
  const context = useContext(OnlineStatusContext);
  if (!context) throw new Error('useOnlineStatus must be used within OnlineStatusProvider');
  return context;
}
