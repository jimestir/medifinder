import { useEffect, useEffectEvent, useState } from 'react';
import { apiBaseUrl } from '../lib/api';
import { getToken } from '../lib/auth-storage';
import { subscribePharmacy, type FeedState } from '../lib/pharmacyEvents';
import type { PharmacyEvent } from '../types';

export function usePharmacyEvents(
  enabled: boolean,
  onEvent: (event: PharmacyEvent) => void,
  onOpen?: () => void
) {
  const [state, setState] = useState<FeedState>('connecting');
  const [attempt, setAttempt] = useState(0);
  const receive = useEffectEvent(onEvent);
  const opened = useEffectEvent(() => onOpen?.());
  useEffect(() => {
    if (!enabled) return;
    return subscribePharmacy({
      url: apiBaseUrl + '/api/events/pharmacy',
      getToken,
      onState(next) {
        setState(next);
        if (next === 'open') opened();
      },
      onEvent: event => receive(event)
    });
  }, [enabled, attempt]);
  return {
    state,
    reconnect() {
      setState('connecting');
      setAttempt(n => n + 1);
    }
  };
}
