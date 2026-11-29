import { Button, Card, Empty, List, Space, Tag, Typography } from 'antd';
import { useOnlineStatus } from '../auth/OnlineStatusContext';
import { useOfflineDrafts } from '../data/OfflineDraftContext';
import { useLanguage } from '../i18n/LanguageContext';

export default function OfflineQueueCard(): React.ReactElement {
  const { t } = useLanguage();
  const { isOnline } = useOnlineStatus();
  const { drafts, removeDraft, syncDrafts } = useOfflineDrafts();

  return (
    <Card
      className="workbench-panel offline-queue-card"
      title={t('offline.queue')}
      extra={isOnline ? <Button size="small" onClick={() => void syncDrafts()} disabled={!drafts.length}>{t('offline.sync')}</Button> : null}
    >
      {!isOnline ? <Typography.Paragraph type="warning">{t('offline.paperFallback')}</Typography.Paragraph> : null}
      {drafts.length ? (
        <List
          className="offline-draft-list"
          dataSource={drafts}
          renderItem={(draft) => (
            <List.Item>
              <div className="offline-draft-item">
                <div className="offline-draft-heading">
                  <Tag color={draft.status === 'failed' ? 'red' : draft.status === 'syncing' ? 'blue' : 'orange'}>
                    {t(`feedback.${draft.status === 'waiting' ? 'waiting' : draft.status === 'syncing' ? 'syncing' : 'disconnected'}`)}
                  </Tag>
                  <Typography.Text strong>{draft.pageId}</Typography.Text>
                </div>
                <div className="offline-draft-meta">{new Date(draft.createdAt).toLocaleString()}</div>
                {draft.error ? <Typography.Paragraph type="danger" className="offline-draft-note">{draft.error}</Typography.Paragraph> : null}
                <Space size="small">
                  <Button size="small" onClick={() => removeDraft(draft.id)}>{t('offline.remove')}</Button>
                  {draft.status === 'failed' ? <Button size="small" type="primary" onClick={() => void syncDrafts()}>{t('offline.retry')}</Button> : null}
                </Space>
              </div>
            </List.Item>
          )}
        />
      ) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('offline.noDrafts')} />}
    </Card>
  );
}
