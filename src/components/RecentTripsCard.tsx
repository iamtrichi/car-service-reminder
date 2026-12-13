import React, { useMemo } from 'react';
import {
  IonCard,
  IonCardContent,
  IonIcon,
  IonText,
  IonChip,
} from '@ionic/react';
import { navigate, chevronForward } from 'ionicons/icons';
import { useTranslation } from 'react-i18next';
import { useVehicleStore } from '../store/vehicleStore';

interface Props {
  vehicleId: string;
  onOpen: () => void;
  'data-tour'?: string;
}

/**
 * Compact clickable summary of the vehicle's recent GPS trips, shown under the
 * "Dashboard" (upcoming) tab. Highlights trips that still need to be verified
 * and opens the dedicated trips page on tap.
 */
const RecentTripsCard: React.FC<Props> = ({ vehicleId, onOpen, ...rest }) => {
  const { t } = useTranslation();
  const trips = useVehicleStore(s => s.trips);

  const vehicleTrips = useMemo(
    () => trips.filter(trip => trip.vehicleId === vehicleId),
    [trips, vehicleId]
  );

  const needsReview = vehicleTrips.filter(trip => trip.status === 'needs_review').length;
  const iconColor = needsReview > 0 ? 'warning' : vehicleTrips.length > 0 ? 'success' : 'medium';

  const subtitle =
    vehicleTrips.length === 0
      ? t('trips.empty')
      : needsReview > 0
        ? t('trips.needsReviewBadge', { count: needsReview })
        : t('trips.allVerified');

  return (
    <IonCard
      button
      onClick={onOpen}
      style={{ margin: '8px 12px', borderRadius: '12px', '--background': 'var(--ion-color-light)' } as any}
      data-tour={rest['data-tour']}
    >
      <IonCardContent>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <IonIcon icon={navigate} size="large" color={iconColor} style={{ flexShrink: 0 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
              <strong style={{ fontSize: '15px' }}>{t('trips.title')}</strong>
              <IonChip style={{ height: '18px', fontSize: '10px', margin: 0, whiteSpace: 'nowrap' }} color={iconColor}>
                {vehicleTrips.length}
              </IonChip>
            </div>
            <IonText color={needsReview > 0 ? 'warning' : vehicleTrips.length > 0 ? 'success' : 'medium'}>
              <p style={{ fontSize: '12px', margin: '2px 0 0' }}>{subtitle}</p>
            </IonText>
          </div>
          <IonIcon icon={chevronForward} color="medium" style={{ flexShrink: 0 }} />
        </div>
      </IonCardContent>
    </IonCard>
  );
};

export default RecentTripsCard;
