import React, { useState } from 'react';
import { useHistory } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { IonButton, IonCard, IonIcon, IonToast } from '@ionic/react';
import { add, apps, close } from 'ionicons/icons';
import { useVehicleStore } from '../store/vehicleStore';
import { useWidgetStatusStore } from '../store/widgetStatusStore';
import {
  dismissDashboardPromo,
  getRemainingCategories,
  hasAnyWidget,
  isDashboardPromoDismissed,
  requestWidgetPin,
} from '../services/widgetPromoService';
import WidgetPreview from './WidgetPreview';

/**
 * Dashboard widget promotion.
 * - Full card while no widget has been added.
 * - Compact card when some widgets exist but categories remain.
 * - Hidden once dismissed or all categories are installed.
 * Installation is only ever inferred from the native instance counts.
 */
const WidgetPromoCard: React.FC = () => {
  const history = useHistory();
  const { t } = useTranslation();
  const vehicleCount = useVehicleStore(s => s.vehicles.length);
  const ready = useWidgetStatusStore(s => s.ready);
  const counts = useWidgetStatusStore(s => s.counts);
  const [dismissed, setDismissed] = useState(() => isDashboardPromoDismissed());
  const [toastMsg, setToastMsg] = useState('');
  const [showToast, setShowToast] = useState(false);

  if (!ready || dismissed || vehicleCount === 0) return null;

  const remaining = getRemainingCategories(counts);
  if (remaining.length === 0) return null;

  const anyInstalled = hasAnyWidget(counts);

  const handleDismiss = () => {
    dismissDashboardPromo();
    setDismissed(true);
  };

  const handleExplore = () => {
    history.push('/widgets');
  };

  const handleAdd = async () => {
    const result = await requestWidgetPin('service_medium');
    if (!result.supported || !result.requested) {
      history.push('/widgets');
      return;
    }
    setToastMsg(t('widgets.pinRequested'));
    setShowToast(true);
    // One-shot re-check: some launchers pin without backgrounding the app.
    window.setTimeout(() => {
      void useWidgetStatusStore.getState().refresh();
    }, 1500);
  };

  if (!anyInstalled) {
    return (
      <>
        <IonCard style={{ margin: '12px 12px 0', borderRadius: '18px', overflow: 'hidden' }}>
          <div
            style={{
              padding: '16px',
              background:
                'linear-gradient(135deg, rgba(27,79,137,0.13), rgba(38,128,194,0.05))',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px' }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <h2 style={{ margin: 0, fontSize: '17px', fontWeight: 700 }}>
                  {t('widgets.dashboardTitle')}
                </h2>
                <p
                  style={{
                    margin: '5px 0 0',
                    fontSize: '13px',
                    lineHeight: 1.45,
                    color: 'var(--ion-color-medium)',
                  }}
                >
                  {t('widgets.dashboardDesc')}
                </p>
              </div>
              <IonButton
                fill="clear"
                size="small"
                color="medium"
                aria-label={t('widgets.dashboardDismiss')}
                onClick={handleDismiss}
                style={{ margin: '-8px -8px 0 0' }}
              >
                <IonIcon icon={close} />
              </IonButton>
            </div>

            <div
              style={{
                display: 'flex',
                gap: '10px',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '14px 0 12px',
              }}
            >
              <div style={{ width: '152px', flexShrink: 0 }}>
                <WidgetPreview variant="service_medium" className="wp-promo" />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '66px' }}>
                <WidgetPreview variant="fuel" className="wp-promo" />
                <WidgetPreview variant="expenses" className="wp-promo" />
              </div>
            </div>

            <IonButton expand="block" onClick={handleAdd}>
              <IonIcon icon={add} slot="start" />
              {t('widgets.dashboardAdd')}
            </IonButton>
            <IonButton expand="block" fill="clear" size="small" onClick={handleExplore}>
              {t('widgets.dashboardExplore')}
            </IonButton>
          </div>
        </IonCard>
        <IonToast
          isOpen={showToast}
          message={toastMsg}
          duration={3000}
          position="top"
          onDidDismiss={() => setShowToast(false)}
        />
      </>
    );
  }

  return (
    <>
      <IonCard style={{ margin: '12px 12px 0', borderRadius: '14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 12px' }}>
          <IonIcon icon={apps} color="primary" style={{ fontSize: '24px', flexShrink: 0 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 600 }}>
              {t('widgets.compactTitle')}
            </h3>
            <p
              style={{
                margin: '2px 0 0',
                fontSize: '12px',
                color: 'var(--ion-color-medium)',
                lineHeight: 1.35,
              }}
            >
              {t('widgets.compactDesc', { count: remaining.length })}
            </p>
          </div>
          <IonButton size="small" fill="clear" color="primary" onClick={handleExplore}>
            {t('widgets.dashboardExplore')}
          </IonButton>
          <IonButton
            fill="clear"
            size="small"
            color="medium"
            aria-label={t('widgets.dashboardDismiss')}
            onClick={handleDismiss}
          >
            <IonIcon icon={close} />
          </IonButton>
        </div>
      </IonCard>
      <IonToast
        isOpen={showToast}
        message={toastMsg}
        duration={3000}
        position="top"
        onDidDismiss={() => setShowToast(false)}
      />
    </>
  );
};

export default WidgetPromoCard;
