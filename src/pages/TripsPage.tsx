import React, { useMemo, useState } from 'react';
import { useHistory, useParams } from 'react-router-dom';
import {
  IonPage,
  IonHeader,
  IonToolbar,
  IonTitle,
  IonButtons,
  IonBackButton,
  IonContent,
  IonList,
  IonItem,
  IonLabel,
  IonIcon,
  IonButton,
  IonChip,
  IonAlert,
  useIonViewWillEnter,
} from '@ionic/react';
import { navigate, trash } from 'ionicons/icons';
import { useTranslation } from 'react-i18next';
import { useVehicleStore } from '../store/vehicleStore';
import { reconcilePendingTrips } from '../services/autoMileageService';

const TripsPage: React.FC = () => {
  const { t, i18n } = useTranslation();
  const history = useHistory();
  const { vehicleId } = useParams<{ vehicleId: string }>();

  const vehicles = useVehicleStore(s => s.vehicles);
  const allTrips = useVehicleStore(s => s.trips);
  const verifyTrip = useVehicleStore(s => s.verifyTrip);
  const deleteTrip = useVehicleStore(s => s.deleteTrip);

  const [verifyTripId, setVerifyTripId] = useState<string | null>(null);
  const [deleteTripId, setDeleteTripId] = useState<string | null>(null);

  // Pull any trips recorded natively while the app was away.
  useIonViewWillEnter(() => {
    reconcilePendingTrips().catch(() => {});
  });

  const vehicle = vehicles.find(v => v.id === vehicleId);
  const trips = useMemo(
    () =>
      allTrips
        .filter(trip => trip.vehicleId === vehicleId)
        .sort((a, b) => new Date(b.endedAt).getTime() - new Date(a.endedAt).getTime()),
    [allTrips, vehicleId]
  );

  const vehicleLabel = vehicle ? vehicle.name || `${vehicle.make} ${vehicle.model}` : '';

  const tripToVerify = trips.find(trip => trip.id === verifyTripId);
  const tripToDelete = trips.find(trip => trip.id === deleteTripId);

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar color="primary">
          <IonButtons slot="start">
            <IonBackButton defaultHref={`/vehicle/${vehicleId}`} />
          </IonButtons>
          <IonTitle>{t('trips.title')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent>
        {trips.length === 0 ? (
          <div className="ion-padding ion-text-center" style={{ marginTop: '24px' }}>
            <IonIcon icon={navigate} style={{ fontSize: '48px', color: 'var(--ion-color-medium)' }} />
            <p style={{ color: 'var(--ion-color-medium)' }}>{t('trips.empty')}</p>
          </div>
        ) : (
          <IonList>
            {trips.map(trip => {
              const needsReview = trip.status === 'needs_review';
              return (
                <IonItem
                  key={trip.id}
                  button={needsReview}
                  onClick={() => {
                    if (needsReview) setVerifyTripId(trip.id);
                  }}
                >
                  <IonIcon
                    slot="start"
                    icon={navigate}
                    color={needsReview ? 'warning' : 'success'}
                  />
                  <IonLabel className="ion-text-wrap">
                    <h2 style={{ fontWeight: 600 }}>{trip.distanceKm} km</h2>
                    <p>{new Date(trip.endedAt).toLocaleString(i18n.language)}</p>
                    <p>
                      {t('trips.parkedAt')}: {trip.parkedAt || t('trips.noParkedLocation')}
                    </p>
                  </IonLabel>
                  <IonChip
                    slot="end"
                    color={needsReview ? 'warning' : 'success'}
                    style={{ height: '22px', fontSize: '11px', margin: 0, whiteSpace: 'nowrap' }}
                  >
                    {needsReview ? t('trips.needsReview') : t('trips.verified')}
                  </IonChip>
                  <IonButton
                    slot="end"
                    fill="clear"
                    color="danger"
                    onClick={event => {
                      event.stopPropagation();
                      setDeleteTripId(trip.id);
                    }}
                  >
                    <IonIcon icon={trash} slot="icon-only" />
                  </IonButton>
                </IonItem>
              );
            })}
          </IonList>
        )}

        {/* Verify trip alert */}
        <IonAlert
          isOpen={!!verifyTripId}
          header={t('trips.verifyTitle')}
          message={
            tripToVerify
              ? t('trips.verifyMessage', {
                  km: tripToVerify.distanceKm,
                  vehicle: vehicleLabel,
                  parkedAt: tripToVerify.parkedAt || t('trips.noParkedLocation'),
                })
              : ''
          }
          buttons={[
            {
              text: t('common.cancel'),
              role: 'cancel',
              handler: () => setVerifyTripId(null),
            },
            {
              text: t('trips.verifyConfirm'),
              handler: () => {
                if (verifyTripId) verifyTrip(verifyTripId);
                setVerifyTripId(null);
              },
            },
          ]}
          onDidDismiss={() => setVerifyTripId(null)}
        />

        {/* Delete trip alert */}
        <IonAlert
          isOpen={!!deleteTripId}
          header={t('trips.deleteTitle')}
          message={
            tripToDelete
              ? tripToDelete.status === 'verified'
                ? t('trips.deleteMessage', { km: tripToDelete.distanceKm })
                : t('trips.deleteNeedsReviewMessage')
              : ''
          }
          buttons={
            tripToDelete && tripToDelete.status === 'verified'
              ? [
                  {
                    text: t('common.cancel'),
                    role: 'cancel',
                    handler: () => setDeleteTripId(null),
                  },
                  {
                    text: t('trips.deleteRecordOnly'),
                    handler: () => {
                      if (deleteTripId) deleteTrip(deleteTripId, false);
                      setDeleteTripId(null);
                    },
                  },
                  {
                    text: t('trips.deleteSubtract', { km: tripToDelete.distanceKm }),
                    role: 'destructive',
                    handler: () => {
                      if (deleteTripId) deleteTrip(deleteTripId, true);
                      setDeleteTripId(null);
                    },
                  },
                ]
              : [
                  {
                    text: t('common.cancel'),
                    role: 'cancel',
                    handler: () => setDeleteTripId(null),
                  },
                  {
                    text: t('common.delete'),
                    role: 'destructive',
                    handler: () => {
                      if (deleteTripId) deleteTrip(deleteTripId, false);
                      setDeleteTripId(null);
                    },
                  },
                ]
          }
          onDidDismiss={() => setDeleteTripId(null)}
        />
      </IonContent>
    </IonPage>
  );
};

export default TripsPage;
