import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IonApp, IonRouterOutlet, IonSplitPane, IonSpinner, setupIonicReact } from '@ionic/react';
import { IonReactRouter } from '@ionic/react-router';
import { Route, Redirect, useHistory, useLocation } from 'react-router-dom';
import { Keyboard } from '@capacitor/keyboard';
import { LocalNotifications } from '@capacitor/local-notifications';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor, SystemBars, SystemBarType, SystemBarsStyle } from '@capacitor/core';

/* Core CSS required for Ionic components to work properly */
import '@ionic/react/css/core.css';
/* Basic CSS for apps built with Ionic */
import '@ionic/react/css/normalize.css';
import '@ionic/react/css/structure.css';
import '@ionic/react/css/typography.css';
/* Optional CSS utils */
import '@ionic/react/css/padding.css';
import '@ionic/react/css/float-elements.css';
import '@ionic/react/css/text-alignment.css';
import '@ionic/react/css/text-transformation.css';
import '@ionic/react/css/flex-utils.css';
import '@ionic/react/css/display.css';

/* Theme variables */
import './theme/variables.css';

import i18n from './i18n';
import { useVehicleStore } from './store/vehicleStore';
import { preloadAllMakes, getMakeImageUrl } from './services/serviceConfigService';
import { initPreferencesCache } from './services/preferencesService';
import { getString, setItem } from './services/preferencesService';
import { buildWidgetSummary, publishWidgetSummary } from './services/widgetService';
import {
  scheduleMileageReminders,
  cancelMileageReminders,
  scheduleWeeklySpendingNotification,
  cancelWeeklySpendingNotifications,
  scheduleDocumentRenewalNotifications,
  cancelDocumentRenewalNotifications,
  scheduleServiceComingSoonNotifications,
  cancelServiceComingSoonNotifications,
  hasPermissionPromptBeenShown,
  getNotificationPermissionStatus,
  getNotificationPreference,
  getWeeklySpendingPreference,
  getDocumentRenewalPreference,
  getServiceSoonPreference,
} from './services/notificationService';
import PermissionPrompt from './components/PermissionPrompt';
import CoachMarks from './components/CoachMarks';
import { ADMOB_IS_TESTING, requestUMPConsent } from './services/admobUtilits';
import Menu from './components/Menu';
import Dashboard from './pages/Dashboard';
import AddVehicle from './pages/AddVehicle';
import VehicleDetail from './pages/VehicleDetail';
import Reminders from './pages/Reminders';
import ContactUs from './pages/ContactUs';
import NotificationSchedule from './pages/NotificationSchedule';
import PrivacySettings from './pages/PrivacySettings';
import Settings from './pages/Settings';
import Statistics from './pages/Statistics';
import FuelPage from './pages/FuelPage';
import DocumentsPage from './pages/DocumentsPage';
import TripsPage from './pages/TripsPage';
import WidgetsPage from './pages/WidgetsPage';
import { WidgetSuggestionsProvider } from './components/WidgetSuggestions';
import { useWidgetStatusStore } from './store/widgetStatusStore';
import { AdMob } from '@capacitor-community/admob';
import { useBackButton } from './hooks/useBackButton';
import { primeCurrencyDetection } from './services/currencyService';
import { useAdLoadingStore } from './store/adLoadingStore';
import { openPlayStore } from './services/appUpdateService';
import {
  initAutoMileage,
  reconcilePendingTrips,
  syncAutoMileageConfig,
} from './services/autoMileageService';
import VersionCheckGate from './components/VersionCheckGate';

setupIonicReact();

/**
 * Context for sharing notification enabled state across all components
 */
export const NotificationContext = React.createContext<{
  isEnabled: boolean;
  setIsEnabled: (enabled: boolean) => void;
}>({
  isEnabled: false,
  setIsEnabled: () => {},
});

/**
 * Context for requesting the app walkthrough to be shown
 * (used by Settings page to replay the tour, and by Dashboard
 * for the first-launch opt-in card)
 */
export const WalkthroughContext = React.createContext<{
  requestShowWalkthrough: () => void;
  isTourActive: boolean;
  showTourPrompt: boolean;
  acceptTourPrompt: () => void;
  declineTourPrompt: () => void;
}>({
  requestShowWalkthrough: () => {},
  isTourActive: false,
  showTourPrompt: false,
  acceptTourPrompt: () => {},
  declineTourPrompt: () => {},
});

/**
 * Inner component rendered inside IonReactRouter so that
 * react-router hooks (useLocation, useHistory) are available.
 */
const AppContent: React.FC<{ onFirstLaunchPrompt: () => void }> = ({ onFirstLaunchPrompt }) => {
  useBackButton();
  const history = useHistory();
  const location = useLocation();
  const vehicles = useVehicleStore(s => s.vehicles);
  const loading = useVehicleStore(s => s.loading);

  // First-launch tour *prompt*: only when persisted data has finished loading,
  // the flag is unset, the user really has 0 vehicles, and the Dashboard is
  // the current page (after a short delay so the dashboard paints first).
  // We gate on `loading === false` so an app update / cold start can never
  // mistake the store's initial `vehicles: []` for a genuinely new user.
  // Lives here — inside IonReactRouter — because useLocation is unavailable
  // in the parent App.
  const onFirstLaunchPromptRef = useRef(onFirstLaunchPrompt);
  onFirstLaunchPromptRef.current = onFirstLaunchPrompt;

  useEffect(() => {
    if (loading) return;
    const timer = setTimeout(() => {
      const shown = getString('csr_walkthrough_shown');
      if (!shown && vehicles.length === 0 && location.pathname === '/dashboard') {
        onFirstLaunchPromptRef.current();
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [loading, vehicles.length, location.pathname]);

  useEffect(() => {
    primeCurrencyDetection();

    // Listen for keyboard show/hide events to add a CSS class to the body
    // This allows Ionic pages to hide footers or adjust layout when keyboard is visible
    const showListener = Keyboard.addListener('keyboardWillShow', () => {
      document.body.classList.add('keyboard-visible');
    });
    const hideListener = Keyboard.addListener('keyboardWillHide', () => {
      document.body.classList.remove('keyboard-visible');
    });

    // Listen for notification tap to navigate to the relevant page
    const notificationListener = LocalNotifications.addListener(
      'localNotificationActionPerformed',
      (notificationAction) => {
        const extra = notificationAction.notification?.extra;
        if (!extra) return;

        if (extra.vehicleId) {
          // Mileage reminder tap → open vehicle detail
          history.push(`/vehicle/${extra.vehicleId}`);
        } else if (extra.type === 'weekly_spending') {
          history.push('/statistics');
        } else if (extra.type === 'document_renewal' || extra.type === 'service_soon') {
          history.push('/reminders');
        }
      }
    );

    return () => {
      showListener.then(l => l.remove());
      hideListener.then(l => l.remove());
      notificationListener.then(l => l.remove());
    };
  }, [history]);

  // Handle home-screen widget deep links (carservice://open?vehicle=<id>&tab=<tab>).
  // Cold start -> getLaunchUrl(); warm start (singleTask onNewIntent) -> appUrlOpen.
  useEffect(() => {
    const openDeepLink = (url: string | null | undefined) => {
      if (!url) return;
      try {
        const parsed = new URL(url);
        if (parsed.protocol !== 'carservice:') return;
        const vehicleId = parsed.searchParams.get('vehicle');
        if (!vehicleId) return;
        const tab = parsed.searchParams.get('tab') || 'upcoming';
        if (tab === 'fuel') {
          history.push(`/vehicle/${vehicleId}/fuel`);
        } else {
          history.push(`/vehicle/${vehicleId}?tab=${tab}`);
        }
      } catch {
        // ignore malformed deep links
      }
    };

    CapacitorApp.getLaunchUrl()
      .then(res => openDeepLink(res?.url))
      .catch(() => {});
    const subscription = CapacitorApp.addListener('appUrlOpen', event =>
      openDeepLink(event.url)
    );

    return () => {
      subscription.then(s => s.remove());
    };
  }, [history]);

  return (
    <IonSplitPane contentId="main">
      <Menu />
      <IonRouterOutlet id="main">
        <Route exact path="/" render={() => <Redirect to="/dashboard" />} />
        <Route exact path="/dashboard" component={Dashboard} />
        <Route exact path="/add-vehicle" component={AddVehicle} />
        <Route exact path="/add-vehicle/:vehicleId" component={AddVehicle} />
        <Route exact path="/vehicle/:vehicleId" component={VehicleDetail} />
        <Route exact path="/vehicle/:vehicleId/fuel" component={FuelPage} />
        <Route exact path="/vehicle/:vehicleId/documents" component={DocumentsPage} />
        <Route exact path="/vehicle/:vehicleId/trips" component={TripsPage} />
        <Route exact path="/reminders" component={Reminders} />
        <Route exact path="/contact-us" component={ContactUs} />
        <Route exact path="/notification-schedule" component={NotificationSchedule} />
        <Route exact path="/privacy-settings" component={PrivacySettings} />
        <Route exact path="/settings" component={Settings} />
        <Route exact path="/statistics" component={Statistics} />
        <Route exact path="/widgets" component={WidgetsPage} />
      </IonRouterOutlet>
    </IonSplitPane>
  );
};

/** Publish the home-screen widget from the current store snapshot. */
const publishCurrentWidget = () => {
  const state = useVehicleStore.getState();
  const primary = state.vehicles[0];
  if (!primary) {
    publishWidgetSummary(null).catch(() => {});
    return;
  }
  getMakeImageUrl(primary.make)
    .catch(() => '')
    .then(brandLogoPath =>
      publishWidgetSummary(
        buildWidgetSummary(
          state.vehicles,
          state.serviceIntervals,
          state.vehicleDocuments,
          state.serviceRecords,
          state.fuelRecords,
          brandLogoPath
        )
      )
    )
    .catch(() => {});
};

const App: React.FC = () => {
  const loadData = useVehicleStore(s => s.loadData);
  const loading = useVehicleStore(s => s.loading);
  const vehicles = useVehicleStore(s => s.vehicles);
  const serviceRecords = useVehicleStore(s => s.serviceRecords);
  const fuelRecords = useVehicleStore(s => s.fuelRecords);
  const vehicleDocuments = useVehicleStore(s => s.vehicleDocuments);
  const serviceIntervals = useVehicleStore(s => s.serviceIntervals);
  const [showPermissionPrompt, setShowPermissionPrompt] = useState(false);
  const [showWalkthrough, setShowWalkthrough] = useState(false);
  const [showTourPrompt, setShowTourPrompt] = useState(false);
  const [isNotificationEnabled, setIsNotificationEnabled] = useState(() => {
    // Initialize from Preferences (loaded before React render)
    const preference = getString('csr_notifications_enabled');
    return preference !== 'false';
  });

  useEffect(() => {
    // Initialize the Preferences cache from native storage
    initPreferencesCache().then(() => {
      // Load vehicles/store data once cache is ready
      loadData();
      initAutoMileage().catch(() => {});
    }).catch(() => {
      loadData();
      initAutoMileage().catch(() => {});
    });

    // Preload make/model data to keep make selections snappy
    preloadAllMakes().catch(() => {});

    // Read which home-screen widgets are installed once on start.
    void useWidgetStatusStore.getState().refresh();

    // Keep the app edge-to-edge but show the native status bar. With
    // insetsHandling:'disable' the app draws under the bar and the WebView's
    // env(safe-area-inset-top) (viewport-fit=cover) pushes the header content
    // below it, while the toolbar's blue background reaches y=0.
    // SystemBarsStyle.Dark = light (white) icons, for contrast on that blue.
    if (Capacitor.isNativePlatform()) {
      SystemBars.show({ bar: SystemBarType.StatusBar }).catch(() => {});
      SystemBars.setStyle({
        style: SystemBarsStyle.Dark,
        bar: SystemBarType.StatusBar,
      }).catch(() => {});
    }

    // Always initialize AdMob first, then request UMP consent
    (async () => {
      try {
        await AdMob.initialize({
          initializeForTesting: ADMOB_IS_TESTING,
        });
        await requestUMPConsent();
      } catch (error) {
        console.error('AdMob initialization failed:', error);
      }
    })();
  }, []);

  // Keep the home-screen widget in sync with store mutations (add/edit service,
  // fuel, documents, mileage, records). Gated on `!loading` so the widget is
  // never cleared with the store's initial empty arrays before loadData().
  useEffect(() => {
    if (loading) return;
    publishCurrentWidget();
  }, [loading, vehicles, serviceIntervals, serviceRecords, fuelRecords, vehicleDocuments]);

  // Keep the native address→vehicle mapping in sync with edits to vehicles.
  useEffect(() => {
    if (loading) return;
    syncAutoMileageConfig(vehicles).catch(() => {});
  }, [loading, vehicles]);

  // Refresh the widget when the app returns to the foreground so date/month
  // rollovers and any changes made elsewhere are reflected.
  useEffect(() => {
    const subscription = CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        publishCurrentWidget();
        // The user may have added/removed a widget on the launcher.
        void useWidgetStatusStore.getState().refresh();
        // Turn any trips recorded while the app was in the background into
        // "needs review" entries.
        reconcilePendingTrips().catch(() => {});
      }
    });
    return () => {
      subscription.then(s => s.remove());
    };
  }, []);

  // Re-publish with the new language's strings when the app language changes.
  useEffect(() => {
    const handler = () => publishCurrentWidget();
    i18n.on('languageChanged', handler);
    return () => {
      i18n.off('languageChanged', handler);
    };
  }, []);

  // Handle notification scheduling once vehicles are loaded
  useEffect(() => {
    if (vehicles.length === 0) return;

    const initNotifications = async () => {
      try {
        // Check user's notification preference
        const userPrefersNotifications = getNotificationPreference();

        // Cancel all previously scheduled notifications to avoid duplicates
        await cancelMileageReminders();
        await cancelWeeklySpendingNotifications();
        await cancelDocumentRenewalNotifications();
        await cancelServiceComingSoonNotifications();

        // If user has disabled notifications, don't schedule anything
        if (!userPrefersNotifications) return;

        // Check if we already have permission
        const permStatus = await getNotificationPermissionStatus();

        if (permStatus.display === 'granted') {
          // Permission already granted, schedule everything directly
          await scheduleMileageReminders(vehicles);
          await scheduleWeeklySpendingNotification({
            vehicles,
            serviceRecords,
            fuelRecords,
            vehicleDocuments,
          });
          await scheduleDocumentRenewalNotifications({ vehicleDocuments });
          await scheduleServiceComingSoonNotifications({
            intervals: serviceIntervals,
            vehicles,
          });
        } else if (!hasPermissionPromptBeenShown()) {
          // Permission not granted yet and prompt hasn't been shown
          // Show the custom permission explanation UI
          setShowPermissionPrompt(true);
        }
      } catch (error) {
        console.error('Error initializing notifications:', error);
      }
    };

    initNotifications();
  }, [vehicles, serviceRecords, fuelRecords, vehicleDocuments]);

  // Re-schedule notifications when the user changes language
  // to update notification text to the new language
  useEffect(() => {
    const handleLanguageChange = async () => {
      if (vehicles.length > 0) {
        // Check if user wants notifications before re-scheduling
        const userPrefersNotifications = getNotificationPreference();
        if (!userPrefersNotifications) return;

        // Cancel all and re-schedule with the new language
        await cancelMileageReminders();
        await cancelWeeklySpendingNotifications();
        await cancelDocumentRenewalNotifications();
        await cancelServiceComingSoonNotifications();

        const permStatus = await getNotificationPermissionStatus();
        if (permStatus.display === 'granted') {
          await scheduleMileageReminders(vehicles);
          await scheduleWeeklySpendingNotification({
            vehicles,
            serviceRecords,
            fuelRecords,
            vehicleDocuments,
          });
          await scheduleDocumentRenewalNotifications({ vehicleDocuments });
          await scheduleServiceComingSoonNotifications({
            intervals: serviceIntervals,
            vehicles,
          });
        }
      }
    };

    i18n.on('languageChanged', handleLanguageChange);

    return () => {
      i18n.off('languageChanged', handleLanguageChange);
    };
  }, [vehicles, serviceRecords, fuelRecords, vehicleDocuments, serviceIntervals]);

  const handlePermissionPromptDismiss = async () => {
    setShowPermissionPrompt(false);
    // Re-check permission status and schedule if granted and user prefers
    const userPrefersNotifications = getNotificationPreference();
    if (userPrefersNotifications) {
      const status = await getNotificationPermissionStatus();
      if (status.display === 'granted') {
        await scheduleMileageReminders(vehicles);
        await scheduleWeeklySpendingNotification({
          vehicles,
          serviceRecords,
          fuelRecords,
          vehicleDocuments,
        });
        await scheduleDocumentRenewalNotifications({ vehicleDocuments });
        await scheduleServiceComingSoonNotifications({
          intervals: serviceIntervals,
          vehicles,
        });
      }
    }
  };

  const handleWalkthroughDismiss = () => {
    setShowWalkthrough(false);
  };

  const handleRequestShowWalkthrough = () => {
    // Direct start (Settings replay): never show the opt-in card.
    setShowTourPrompt(false);
    setShowWalkthrough(true);
  };

  const handleFirstLaunchPrompt = () => {
    // First launch with 0 vehicles: ask first, start the spotlight only
    // after the user taps "Start tour".
    setShowTourPrompt(true);
  };

  const handleAcceptTourPrompt = () => {
    setShowTourPrompt(false);
    setShowWalkthrough(true);
  };

  const handleDeclineTourPrompt = () => {
    // Opt-out persists, so the prompt (and the tour) never appears again.
    setItem('csr_walkthrough_shown', 'true');
    setShowTourPrompt(false);
  };

  return (
    <IonApp>
      <VersionCheckGate>
        <NotificationContext.Provider value={{ isEnabled: isNotificationEnabled, setIsEnabled: setIsNotificationEnabled }}>
          <WalkthroughContext.Provider value={{ requestShowWalkthrough: handleRequestShowWalkthrough, isTourActive: showWalkthrough, showTourPrompt, acceptTourPrompt: handleAcceptTourPrompt, declineTourPrompt: handleDeclineTourPrompt }}>
            <IonReactRouter>
              <WidgetSuggestionsProvider>
                <AppContent onFirstLaunchPrompt={handleFirstLaunchPrompt} />
              </WidgetSuggestionsProvider>
              <AdLoadingOverlay />
              <PermissionPrompt
                isOpen={showPermissionPrompt}
                onDismiss={handlePermissionPromptDismiss}
                vehicles={vehicles}
              />
              <CoachMarks
                isActive={showWalkthrough}
                onComplete={handleWalkthroughDismiss}
              />
            </IonReactRouter>
          </WalkthroughContext.Provider>
        </NotificationContext.Provider>
      </VersionCheckGate>
    </IonApp>
  );
};

/** Full-screen overlay that blocks clicks while an ad is loading/displaying */
const AdLoadingOverlay: React.FC = () => {
  const isAdLoading = useAdLoadingStore(s => s.isAdLoading);
  const setAdLoading = useAdLoadingStore(s => s.setAdLoading);
  const { t } = useTranslation();

  useEffect(() => {
    if (isAdLoading) {
      const timer = setTimeout(() => {
        setAdLoading(false);
      }, 4000);
      return () => clearTimeout(timer);
    }
  }, [isAdLoading, setAdLoading]);

  if (!isAdLoading) return null;
  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        zIndex: 99999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0,0,0,0.5)',
      }}
    >
      <div
        style={{
          background: 'white',
          borderRadius: '12px',
          padding: '24px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '12px',
          boxShadow: '0 4px 16px rgba(0,0,0,0.3)',
        }}
      >
        <IonSpinner style={{ width: '40px', height: '40px' }} />
        <span style={{ color: '#333', fontSize: '14px' }}>{t('adLoading')}</span>
      </div>
    </div>
  );
};

export default App;
