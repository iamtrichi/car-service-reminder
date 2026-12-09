import React, { useState } from 'react';
import {
  IonAlert,
  IonBackButton,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonChip,
  IonContent,
  IonHeader,
  IonIcon,
  IonLabel,
  IonPage,
  IonSegment,
  IonSegmentButton,
  IonTitle,
  IonToast,
  IonToolbar,
  useIonViewWillEnter,
} from '@ionic/react';
import { add, checkmarkCircle, informationCircle, refresh } from 'ionicons/icons';
import { useTranslation } from 'react-i18next';
import { WidgetProviderKey } from '../services/widgetBridge';
import {
  WIDGET_CATEGORIES,
  WidgetCategory,
  requestWidgetPin,
} from '../services/widgetPromoService';
import { getProviderCount, useWidgetStatusStore } from '../store/widgetStatusStore';
import WidgetPreview from '../components/WidgetPreview';

const buildInitialSelection = (): Record<WidgetCategory, WidgetProviderKey> => {
  const selection = {} as Record<WidgetCategory, WidgetProviderKey>;
  WIDGET_CATEGORIES.forEach(category => {
    selection[category.id] = category.variants[0].key;
  });
  return selection;
};

const WidgetsPage: React.FC = () => {
  const { t } = useTranslation();
  const ready = useWidgetStatusStore(s => s.ready);
  const supported = useWidgetStatusStore(s => s.supported);
  const counts = useWidgetStatusStore(s => s.counts);
  const refreshStatus = useWidgetStatusStore(s => s.refresh);

  const [selection, setSelection] = useState<Record<WidgetCategory, WidgetProviderKey>>(
    buildInitialSelection
  );
  const [busyKey, setBusyKey] = useState<WidgetProviderKey | null>(null);
  const [showManualHelp, setShowManualHelp] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [showToast, setShowToast] = useState(false);

  // Refresh whenever the page is (re)entered, e.g. after pinning from launcher.
  useIonViewWillEnter(() => {
    void refreshStatus();
  });

  const handleAdd = async (key: WidgetProviderKey) => {
    setBusyKey(key);
    try {
      const result = await requestWidgetPin(key);
      if (!result.supported || !result.requested) {
        setShowManualHelp(true);
        return;
      }
      setToastMsg(t('widgets.pinRequested'));
      setShowToast(true);
      // One-shot re-check: some launchers pin without backgrounding the app.
      window.setTimeout(() => {
        void refreshStatus();
      }, 1500);
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar color="primary">
          <IonButtons slot="start">
            <IonBackButton defaultHref="/dashboard" />
          </IonButtons>
          <IonTitle>{t('widgets.pageTitle')}</IonTitle>
          <IonButtons slot="end">
            <IonButton
              aria-label={t('widgets.refreshA11y')}
              onClick={() => void refreshStatus()}
            >
              <IonIcon slot="icon-only" icon={refresh} />
            </IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>

      <IonContent style={{ '--background': '#f8f9fa' }}>
        <div style={{ padding: '16px 16px 0' }}>
          <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 700 }}>
            {t('widgets.pageTitle')}
          </h2>
          <p
            style={{
              margin: '4px 0 0',
              fontSize: '13px',
              color: 'var(--ion-color-medium)',
              lineHeight: 1.45,
            }}
          >
            {t('widgets.pageSubtitle')}
          </p>
        </div>

        {ready && !supported && (
          <IonCard style={{ margin: '12px', borderRadius: '12px' }}>
            <IonCardContent style={{ padding: '10px 12px' }}>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
                <IonIcon
                  icon={informationCircle}
                  color="primary"
                  style={{ fontSize: '20px', flexShrink: 0, marginTop: '1px' }}
                />
                <span style={{ fontSize: '12px', lineHeight: 1.45, color: 'var(--ion-color-medium)' }}>
                  {t('widgets.manualHint')}
                </span>
              </div>
            </IonCardContent>
          </IonCard>
        )}

        {WIDGET_CATEGORIES.map(category => {
          const variantKey = selection[category.id];
          const variant =
            category.variants.find(v => v.key === variantKey) || category.variants[0];
          const count = getProviderCount(counts, variant.key);
          const installed = count > 0;

          return (
            <IonCard key={category.id} style={{ margin: '12px', borderRadius: '16px' }}>
              <IonCardContent>
                <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700 }}>
                  {t(category.nameKey)}
                </h3>
                <p
                  style={{
                    margin: '4px 0 0',
                    fontSize: '12px',
                    color: 'var(--ion-color-medium)',
                    lineHeight: 1.45,
                  }}
                >
                  {t(category.descKey)}
                </p>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    marginTop: '10px',
                    flexWrap: 'wrap',
                  }}
                >
                  <IonChip
                    color={installed ? 'success' : 'medium'}
                    outline={!installed}
                    style={{ margin: 0, height: '26px' }}
                  >
                    {installed && (
                      <IonIcon
                        icon={checkmarkCircle}
                        style={{ marginInlineEnd: '4px', fontSize: '15px' }}
                      />
                    )}
                    <IonLabel style={{ fontSize: '11px', fontWeight: 600 }}>
                      {installed
                        ? count > 1
                          ? t('widgets.installedCount', { count })
                          : t('widgets.installed')
                        : t('widgets.notInstalled')}
                    </IonLabel>
                  </IonChip>
                  <span style={{ fontSize: '12px', color: 'var(--ion-color-medium)' }}>
                    {t(`widgets.sizes.${variant.sizeKey}`)} · {variant.cells}
                  </span>
                </div>

                {category.variants.length > 1 && (
                  <IonSegment
                    value={variant.key}
                    onIonChange={e => {
                      const value = e.detail.value as WidgetProviderKey | undefined;
                      if (!value) return;
                      setSelection(prev => ({ ...prev, [category.id]: value }));
                    }}
                    style={{ marginTop: '12px' }}
                  >
                    {category.variants.map(v => (
                      <IonSegmentButton key={v.key} value={v.key}>
                        <IonLabel style={{ fontSize: '11px' }}>
                          {t(`widgets.sizes.${v.sizeKey}`)}
                        </IonLabel>
                      </IonSegmentButton>
                    ))}
                  </IonSegment>
                )}

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'center',
                    margin: '12px 0 4px',
                    padding: '12px',
                    borderRadius: '14px',
                    background:
                      'linear-gradient(135deg, rgba(27,79,137,0.08), rgba(38,128,194,0.02))',
                  }}
                >
                  <WidgetPreview variant={variant.key} />
                </div>

                {installed && (
                  <p
                    style={{
                      margin: '4px 0 0',
                      fontSize: '11px',
                      color: 'var(--ion-color-medium)',
                      textAlign: 'center',
                    }}
                  >
                    {t('widgets.alreadyInstalledHint')}
                  </p>
                )}

                <IonButton
                  expand="block"
                  style={{ marginTop: '12px' }}
                  disabled={busyKey === variant.key}
                  onClick={() => handleAdd(variant.key)}
                >
                  <IonIcon icon={add} slot="start" />
                  {installed ? t('widgets.addAnother') : t('widgets.addToHome')}
                </IonButton>
              </IonCardContent>
            </IonCard>
          );
        })}

        <p
          style={{
            margin: '4px 0 0',
            padding: '8px 24px 32px',
            textAlign: 'center',
            fontSize: '12px',
            color: 'var(--ion-color-medium)',
            lineHeight: 1.5,
          }}
        >
          {t('widgets.footerHint')}
        </p>

        <IonAlert
          isOpen={showManualHelp}
          header={t('widgets.pinUnsupportedTitle')}
          message={t('widgets.pinUnsupportedMessage')}
          buttons={[
            {
              text: t('widgets.pinUnsupportedOk'),
              role: 'cancel',
              handler: () => setShowManualHelp(false),
            },
          ]}
          onDidDismiss={() => setShowManualHelp(false)}
        />

        <IonToast
          isOpen={showToast}
          message={toastMsg}
          duration={3000}
          position="top"
          onDidDismiss={() => setShowToast(false)}
        />
      </IonContent>
    </IonPage>
  );
};

export default WidgetsPage;
