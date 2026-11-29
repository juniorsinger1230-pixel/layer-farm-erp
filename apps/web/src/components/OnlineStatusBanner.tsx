import { Alert, Button } from 'antd';
import { useOnlineStatus } from '../auth/OnlineStatusContext';
import { useLanguage } from '../i18n/LanguageContext';
import { useOfflineDrafts } from '../data/OfflineDraftContext';

export default function OnlineStatusBanner(): React.ReactElement | null {
  const { isOnline, wasOffline, clearOfflineFlag } = useOnlineStatus();
  const { drafts, syncDrafts } = useOfflineDrafts();
  const { t } = useLanguage();

  if (!isOnline) {
    return <Alert className="network-status-banner" type="warning" showIcon message={t('feedback.offline')} />;
  }
  if (wasOffline && drafts.length) {
    return (
      <Alert
        className="network-status-banner"
        type="success"
        showIcon
        message={t('offline.backOnline')}
        action={<Button size="small" type="primary" onClick={() => { void syncDrafts(); clearOfflineFlag(); }}>{t('offline.sync')}</Button>}
      />
    );
  }
  return null;
}
