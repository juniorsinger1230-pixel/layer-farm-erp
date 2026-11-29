import { Card, Empty, Timeline } from 'antd';
import { useLanguage } from '../i18n/LanguageContext';
import { safeText } from '../utils/line-items';
import StatusTag from './StatusTag';

interface ApprovalTimelineProps {
  record: Record<string, unknown>;
}

interface TimelineEntry {
  actor: string;
  action: string;
  time: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseHistory(value: unknown): TimelineEntry[] {
  if (!value) return [];
  try {
    const parsed: unknown = typeof value === 'string' ? JSON.parse(value) : value;
    if (!Array.isArray(parsed)) return [];
    return parsed.map((rawItem): TimelineEntry => {
      const item = isRecord(rawItem) ? rawItem : {};
      return {
        actor: safeText(item.actor ?? item.created_by ?? item.reviewer ?? item.user),
        action: safeText(item.action ?? item.status ?? item.decision ?? item.message),
        time: safeText(item.time ?? item.updated_at ?? item.created_at),
      };
    });
  } catch {
    return [];
  }
}

export default function ApprovalTimeline({ record }: ApprovalTimelineProps): React.ReactNode {
  const { t } = useLanguage();
  const status = record.status ?? record.approval_status ?? record.voucher_status ?? record.payment_execution_status;
  const history = parseHistory(record.change_log ?? record.approval_history ?? record.timeline);

  return (
    <Card size="small" title={t('approvalTimeline.title')}>
      {status ? (
        <div style={{ marginBottom: 12 }}>
          {t('approvalTimeline.currentStatus')}: <StatusTag status={safeText(status)} />
        </div>
      ) : null}
      {history.length ? (
        <Timeline
          items={history.map((entry) => ({
            children: (
              <div>
                <div><strong>{t('approvalTimeline.actor')}:</strong> {entry.actor || '-'}</div>
                <div><strong>{t('approvalTimeline.action')}:</strong> {entry.action || '-'}</div>
                <div><strong>{t('approvalTimeline.time')}:</strong> {entry.time || '-'}</div>
              </div>
            ),
          }))}
        />
      ) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('approvalTimeline.noHistory')} />}
    </Card>
  );
}
