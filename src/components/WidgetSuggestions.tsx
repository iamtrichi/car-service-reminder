import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { useHistory } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { IonAlert } from '@ionic/react';
import { useWidgetStatusStore } from '../store/widgetStatusStore';
import {
  WidgetCategory,
  canShowContextualSuggestion,
  markContextualSuggestionShown,
  snoozeContextualSuggestion,
} from '../services/widgetPromoService';

interface WidgetSuggestionsContextValue {
  /** Ask to show a contextual widget suggestion after a successful save. */
  maybeSuggest: (category: WidgetCategory) => Promise<void>;
}

const WidgetSuggestionsContext = createContext<WidgetSuggestionsContextValue>({
  maybeSuggest: async () => {},
});

/** Access the contextual widget-suggestion helper from any page/component. */
export function useWidgetSuggestions(): WidgetSuggestionsContextValue {
  return useContext(WidgetSuggestionsContext);
}

/**
 * Global host for contextual widget suggestions. Mounted inside the router so
 * it can navigate to the widgets page. Frequency limits, dismissal and
 * installed-widget suppression are enforced before the dialog appears.
 */
export const WidgetSuggestionsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const history = useHistory();
  const { t } = useTranslation();
  const [active, setActive] = useState<WidgetCategory | null>(null);
  const checkingRef = useRef(false);

  const maybeSuggest = useCallback(async (category: WidgetCategory) => {
    if (checkingRef.current) return;
    checkingRef.current = true;
    try {
      await useWidgetStatusStore.getState().refresh();
      const counts = useWidgetStatusStore.getState().counts;
      if (!canShowContextualSuggestion(category, counts)) return;
      markContextualSuggestionShown(category);
      setActive(category);
    } finally {
      checkingRef.current = false;
    }
  }, []);

  const handleExplore = () => {
    setActive(null);
    history.push('/widgets');
  };

  const handleLater = () => {
    if (active) snoozeContextualSuggestion(active);
    setActive(null);
  };

  return (
    <WidgetSuggestionsContext.Provider value={{ maybeSuggest }}>
      {children}
      <IonAlert
        isOpen={active !== null}
        header={active ? t(`widgets.suggestion.${active}Title`) : ''}
        message={active ? t(`widgets.suggestion.${active}Message`) : ''}
        buttons={[
          { text: t('widgets.suggestion.later'), role: 'cancel', handler: handleLater },
          { text: t('widgets.suggestion.explore'), handler: handleExplore },
        ]}
        onDidDismiss={() => setActive(null)}
      />
    </WidgetSuggestionsContext.Provider>
  );
};
