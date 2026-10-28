import { useEffect, useState } from 'react';
import { fetchWeather, type Weather } from './weather';

type State = { status: 'loading' } | { status: 'ready'; weather: Weather } | { status: 'error' };

const REFRESH_MS = 10 * 60 * 1000;

export function useWeather(lat: number, lng: number) {
  const [state, setState] = useState<State>({ status: 'loading' });

  useEffect(() => {
    let controller = new AbortController();
    const load = () => {
      controller.abort();
      controller = new AbortController();
      fetchWeather(lat, lng, controller.signal)
        .then((weather) => setState({ status: 'ready', weather }))
        .catch((e) => {
          if (e?.name !== 'AbortError') setState((s) => (s.status === 'ready' ? s : { status: 'error' }));
        });
    };
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, [lat, lng]);

  return state;
}
