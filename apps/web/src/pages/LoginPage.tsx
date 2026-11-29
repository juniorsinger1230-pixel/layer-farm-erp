import { ArrowLeftOutlined, LockOutlined, SafetyCertificateOutlined, UserOutlined } from '@ant-design/icons';
import { Button, Card, Input, Segmented, Select } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiRequestError, login } from '../api';
import { useSession } from '../auth/SessionContext';
import { useLanguage } from '../i18n/LanguageContext';
import type { LanguageCode } from '../i18n/messages';
import '../styles/login.css';

interface CompanyOption {
  company_code: string;
  company_name: string;
}

interface FirstFactor {
  companyCode: string;
  account: string;
  password: string;
}

export default function LoginPage(): React.ReactElement {
  const navigate = useNavigate();
  const { refreshProfile } = useSession();
  const { language, setLanguage, t } = useLanguage();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [account, setAccount] = useState('');
  const [password, setPassword] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [companyCode, setCompanyCode] = useState('THL');
  const [mfaStep, setMfaStep] = useState(false);
  const [firstFactor, setFirstFactor] = useState<FirstFactor | null>(null);
  const [companies, setCompanies] = useState<CompanyOption[]>([
    { company_code: 'THL', company_name: 'THL' },
  ]);
  const loginFormRef = useRef<HTMLFormElement>(null);
  const mfaFormRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    let active = true;
    const loadCompanies = async (): Promise<void> => {
      try {
        const response = await fetch('/api/v1/auth/companies');
        if (!response.ok) return;
        const body = await response.json() as { data?: CompanyOption[] };
        const companyList = body.data;
        if (!companyList) return;
        const firstCompany = companyList[0];
        if (active && firstCompany) {
          setCompanies(companyList);
          setCompanyCode((current) => (
            companyList.some((company) => company.company_code === current)
              ? current
              : firstCompany.company_code
          ));
        }
      } catch {
        // Keep the default company when the directory is unavailable.
      }
    };
    void loadCompanies();
    return () => { active = false; };
  }, []);

  const handleLogin = async (event: SubmitEvent): Promise<void> => {
    event.preventDefault();
    const normalizedAccount = account.trim();
    setError('');

    if (!normalizedAccount) {
      setError(t('form.required', { field: t('login.accountAria') }));
      return;
    }
    if (!password) {
      setError(t('form.required', { field: t('login.passwordAria') }));
      return;
    }

    setSubmitting(true);
    try {
      await login({ companyCode, account: normalizedAccount, password });
      await refreshProfile();
      await navigate('/app/workbench');
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === 'MFA_REQUIRED') {
        setFirstFactor({ companyCode, account: normalizedAccount, password });
        setMfaStep(true);
      } else {
        setError(err instanceof Error ? err.message : t('form.saveFailed'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleMfa = async (event: SubmitEvent): Promise<void> => {
    event.preventDefault();
    const normalizedMfaCode = mfaCode.trim();
    setError('');

    if (!/^\d{6}$/.test(normalizedMfaCode)) {
      setError(t('login.mfaPrompt'));
      return;
    }
    if (!firstFactor) return;

    setSubmitting(true);
    try {
      await login({ ...firstFactor, mfaCode: normalizedMfaCode });
      await refreshProfile();
      await navigate('/app/workbench');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('form.saveFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const exitMfa = (): void => {
    setMfaStep(false);
    setFirstFactor(null);
    setMfaCode('');
    setError('');
  };

  useEffect(() => {
    const form = mfaStep ? mfaFormRef.current : loginFormRef.current;
    if (!form) return;

    const handleSubmit = (event: SubmitEvent): void => {
      event.preventDefault();
      if (mfaStep) {
        void handleMfa(event);
      } else {
        void handleLogin(event);
      }
    };

    form.addEventListener('submit', handleSubmit, true);
    return () => form.removeEventListener('submit', handleSubmit, true);
  });

  return (
    <main className="login-page">
      <div className="login-scene" aria-hidden="true">
        <div className="login-sun" />
        <div className="login-cloud login-cloud--one" />
        <div className="login-cloud login-cloud--two" />
        <div className="login-cloud login-cloud--three" />
        <svg className="login-hills" viewBox="0 0 1440 600" preserveAspectRatio="none">
          <path className="login-hill login-hill--back" d="M0,360 C220,250 380,260 560,330 C760,410 980,250 1440,340 L1440,600 L0,600 Z" />
          <path className="login-hill login-hill--middle" d="M0,430 C240,330 420,350 650,410 C890,470 1080,330 1440,400 L1440,600 L0,600 Z" />
          <path className="login-hill login-hill--front" d="M0,500 C260,430 480,470 720,500 C980,530 1180,450 1440,490 L1440,600 L0,600 Z" />
        </svg>
        <div className="login-fence" />
      </div>

      <header className="login-topbar">
        <div className="login-logo" aria-hidden="true"><span /></div>

        {companies.length > 1 ? (
          <Select
            className="login-company-select"
            aria-label={t('login.languageAria')}
            value={companyCode}
            onChange={setCompanyCode}
            options={companies.map((company) => ({
              label: `${company.company_code} · ${company.company_name}`,
              value: company.company_code,
            }))}
          />
        ) : null}

        <Segmented<LanguageCode>
          className="login-language"
          aria-label={t('login.languageAria')}
          value={language}
          onChange={setLanguage}
          options={[
            { label: '简体', value: 'zh-CN' },
            { label: '繁體', value: 'zh-TW' },
            { label: 'English', value: 'en-US' },
          ]}
        />
      </header>

      <section className="login-content">
        <div className="login-brand-panel">
          <p className="login-company-name">{t('common.companyName')}</p>
          <h1 className="login-platform-name">{t('common.platformName')}</h1>
          <p className="login-tagline">{mfaStep ? t('login.mfaPrompt') : t('login.tagline')}</p>
        </div>

        <Card className="login-card" variant="borderless">
          {mfaStep ? (
            <form ref={mfaFormRef} className="login-form">
              <Input
                value={mfaCode}
                onChange={(event) => setMfaCode(event.target.value)}
                prefix={<SafetyCertificateOutlined />}
                inputMode="numeric"
                autoComplete="one-time-code"
                aria-label={t('login.mfaAria')}
                placeholder={t('login.mfaPlaceholder')}
              />

              <div className="login-mfa-actions">
                <Button htmlType="button" icon={<ArrowLeftOutlined />} onClick={exitMfa} aria-label={t('login.back')} />
                <Button type="primary" htmlType="submit" loading={submitting}>{t('login.mfaSubmit')}</Button>
              </div>
            </form>
          ) : (
            <form ref={loginFormRef} className="login-form">
              <Input
                value={account}
                onChange={(event) => setAccount(event.target.value)}
                prefix={<UserOutlined />}
                autoComplete="username"
                aria-label={t('login.accountAria')}
                placeholder={t('login.accountPlaceholder')}
              />

              <Input.Password
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                prefix={<LockOutlined />}
                autoComplete="current-password"
                aria-label={t('login.passwordAria')}
                placeholder={t('login.passwordPlaceholder')}
              />

              <Button type="primary" htmlType="submit" block loading={submitting} className="login-submit-button">
                {t('login.submit')}
              </Button>
            </form>
          )}
        </Card>

        <div className="login-error-slot" role={error ? 'alert' : undefined}>{error}</div>

        <footer className="login-background-footer">
          <div className="login-domain-list">
            {[0, 1, 2, 3].map((index) => (
              <span className="login-domain-chip" key={index}>{t(`login.chips.${index}`)}</span>
            ))}
          </div>
          <p className="login-secure-note">{t('common.secureNote')}</p>
        </footer>
      </section>
    </main>
  );
}
