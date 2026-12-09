import React from 'react';
import { useTranslation } from 'react-i18next';
import { IonIcon } from '@ionic/react';
import { car, water, wallet } from 'ionicons/icons';
import { WidgetProviderKey } from '../services/widgetBridge';
import { formatCurrency } from '../services/currencyService';
import { useVehicleStore } from '../store/vehicleStore';
import './widgetPreview.css';

interface WidgetPreviewProps {
  variant: WidgetProviderKey;
  className?: string;
}

interface HeaderProps {
  name: string;
  model: string;
  mileage: string;
  health: string;
}

const PreviewHeader: React.FC<HeaderProps> = ({ name, model, mileage, health }) => (
  <div className="wp-header">
    <div className="wp-photo">
      <IonIcon icon={car} />
    </div>
    <div className="wp-names">
      <div className="wp-name">{name}</div>
      <div className="wp-sub">{model}</div>
      <div className="wp-sub">{mileage}</div>
    </div>
    <div className="wp-health">
      <span className="wp-ring" />
      <span className="wp-health-label">{health}</span>
    </div>
  </div>
);

interface NextProps {
  title: string;
  remaining: string;
  percent: number;
  tone?: 'ok' | 'warn' | 'danger';
}

const NextCard: React.FC<NextProps> = ({ title, remaining, percent, tone = 'warn' }) => (
  <div className="wp-next">
    <div className="wp-next-head">
      <span className={`wp-dot wp-dot-${tone}`} />
      <span className="wp-next-title">{title}</span>
    </div>
    <div className="wp-sub">{remaining}</div>
    <div className="wp-spacer" />
    <div className="wp-progress">
      <span
        style={{
          width: `${percent}%`,
          background: tone === 'danger' ? 'var(--wp-danger)' : tone === 'warn' ? 'var(--wp-warn)' : 'var(--wp-ok)',
        }}
      />
    </div>
  </div>
);

interface RowProps {
  kind: 'fuel' | 'expense';
  label: string;
  value: string;
}

const PreviewRow: React.FC<RowProps> = ({ kind, label, value }) => (
  <div className={`wp-row ${kind === 'fuel' ? 'wp-row-fuel' : 'wp-row-exp'}`}>
    <IonIcon icon={kind === 'fuel' ? water : wallet} />
    <span className="wp-row-label">{label}</span>
    <span className="wp-row-value">{value}</span>
  </div>
);

const WidgetPreview: React.FC<WidgetPreviewProps> = ({ variant, className }) => {
  const { t, i18n } = useTranslation();
  const primary = useVehicleStore(s => s.vehicles[0]);

  const name = primary?.name || t('widgets.previewCarName');
  const make = primary?.make || t('widgets.previewBrand');
  const model = primary?.model || t('widgets.previewModel');
  const fullModel = `${primary?.make || ''} ${primary?.model || ''}`.trim() || t('widgets.previewModel');
  const mileageNumber = (primary?.currentMileage ?? 12450).toLocaleString(i18n.language);
  const mileage = `${mileageNumber} ${t('common.km')}`;
  const health = t('widget.healthGood');
  const remaining = t('vehicleDetail.kmRemaining', { km: '1,200' });
  const oilChange = t('serviceTypes.oil_change');
  const brakePads = t('serviceTypes.brake_pads');
  const airFilter = t('serviceTypes.air_filter');
  const fuelValue = formatCurrency(85);
  const expenseValue = formatCurrency(320);
  const frameClass = `wp-frame wp-${variant}${className ? ` ${className}` : ''}`;

  if (variant === 'fuel') {
    return (
      <div className={frameClass}>
        <div className="wp-small-center">
          <div className="wp-small-label fuel">
            <IonIcon icon={water} />
            {t('widget.fuelConsumption')}
          </div>
          <div className="wp-small-value">6.8 L/100km</div>
        </div>
      </div>
    );
  }

  if (variant === 'expenses') {
    return (
      <div className={frameClass}>
        <div className="wp-small-center">
          <div className="wp-small-label expense">
            <IonIcon icon={wallet} />
            {t('widget.thisMonth')}
          </div>
          <div className="wp-small-value">{expenseValue}</div>
        </div>
      </div>
    );
  }

  if (variant === 'logo') {
    return (
      <div className={frameClass}>
        <div className="wp-small-center">
          <div className="wp-logo-circle" style={{ width: 46, height: 46 }}>
            <IonIcon icon={car} />
          </div>
        </div>
      </div>
    );
  }

  if (variant === 'model_mileage') {
    return (
      <div className={frameClass} style={{ justifyContent: 'center' }}>
        <div className="wp-model-title">{fullModel}</div>
        <div className="wp-mileage-card">{mileage}</div>
      </div>
    );
  }

  if (variant === 'overview') {
    return (
      <div className={frameClass}>
        <div className="wp-overview-head">
          <div className="wp-logo-circle">
            <IonIcon icon={car} />
          </div>
          <div className="wp-names">
            <div className="wp-overview-brand">{make}</div>
            <div className="wp-overview-model">{model}</div>
          </div>
        </div>
        <div className="wp-health-inline">
          <span className="wp-ring" />
          <span>{health}</span>
        </div>
        <div className="wp-divider" />
        <div className="wp-stat-row">
          <span className="wp-stat-label">{t('widget.mileage')}</span>
          <span className="wp-stat-value">{mileage}</span>
        </div>
        <div className="wp-stat-row" style={{ marginTop: 'auto' }}>
          <span className="wp-stat-label">{t('widget.thisMonth')}</span>
        </div>
        <div className="wp-stat-value-primary">{expenseValue}</div>
      </div>
    );
  }

  if (variant === 'service_medium') {
    return (
      <div className={frameClass}>
        <PreviewHeader name={name} model={fullModel} mileage={mileage} health={health} />
        <div className="wp-divider" />
        <div className="wp-body-row">
          <div className="wp-body-col" style={{ flex: 1.5 }}>
            <NextCard title={oilChange} remaining={remaining} percent={62} tone="warn" />
          </div>
          <div className="wp-body-col">
            <PreviewRow kind="fuel" label={t('widget.fuelThisMonth')} value={fuelValue} />
            <PreviewRow kind="expense" label={t('widget.thisMonth')} value={expenseValue} />
          </div>
        </div>
        <div className="wp-actions">
          <div className="wp-action wp-action-primary">{t('widget.addService')}</div>
          <div className="wp-action">{t('widget.logFuel')}</div>
          <div className="wp-action">{t('widget.expensesAction')}</div>
        </div>
      </div>
    );
  }

  if (variant === 'service_large' || variant === 'service_tall') {
    return (
      <div className={frameClass}>
        <PreviewHeader name={name} model={fullModel} mileage={mileage} health={health} />
        <div className="wp-divider" />
        <div className="wp-maint-list">
          <div className="wp-maint-item">
            <div className="wp-maint-head">
              <span className="wp-dot wp-dot-warn" />
              <span className="wp-maint-title">{oilChange}</span>
            </div>
            <div className="wp-sub">{remaining}</div>
          </div>
          <div className="wp-maint-item">
            <div className="wp-maint-head">
              <span className="wp-dot" />
              <span className="wp-maint-title">{brakePads}</span>
            </div>
            <div className="wp-sub">{t('vehicleDetail.kmRemaining', { km: '4,500' })}</div>
          </div>
          {variant === 'service_tall' && (
            <div className="wp-maint-item">
              <div className="wp-maint-head">
                <span className="wp-dot" />
                <span className="wp-maint-title">{airFilter}</span>
              </div>
              <div className="wp-sub">{t('vehicleDetail.kmRemaining', { km: '8,000' })}</div>
            </div>
          )}
        </div>
        <div className="wp-divider" />
        <PreviewRow kind="fuel" label={t('widget.fuelThisMonth')} value={fuelValue} />
        <PreviewRow kind="expense" label={t('widget.thisMonth')} value={expenseValue} />
        <div className="wp-actions">
          <div className="wp-action wp-action-primary">{t('widget.addService')}</div>
          <div className="wp-action">{t('widget.logFuel')}</div>
          <div className="wp-action">{t('widget.expensesAction')}</div>
        </div>
      </div>
    );
  }

  // service_compact (default)
  return (
    <div className={frameClass}>
      <PreviewHeader name={name} model={fullModel} mileage={mileage} health={health} />
      <div className="wp-divider" />
      <NextCard title={oilChange} remaining={remaining} percent={62} tone="warn" />
      <PreviewRow kind="fuel" label={t('widget.fuelThisMonth')} value={fuelValue} />
      <PreviewRow kind="expense" label={t('widget.thisMonth')} value={expenseValue} />
    </div>
  );
};

export default WidgetPreview;
