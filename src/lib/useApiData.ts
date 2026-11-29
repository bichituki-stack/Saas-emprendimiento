import { useEffect, useRef, useState } from 'react';

interface State<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
}

/**
 * Carga datos de la API mientras cambia una llave lógica (por ejemplo un rango de fechas).
 * Descarta respuestas viejas para evitar condiciones de carrera.
 */
export function useApiData<T>(key: string, loader: () => Promise<T>) {
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  const [state, setState] = useState<State<T>>({ data: null, loading: true, error: null });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState((current) => ({ ...current, loading: true, error: null }));
    loaderRef
      .current()
      .then((data) => {
        if (!cancelled) setState({ data, loading: false, error: null });
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        setState((current) => ({
          ...current,
          loading: false,
          error: cause instanceof Error ? cause.message : 'No se pudieron cargar los datos.',
        }));
      });
    return () => {
      cancelled = true;
    };
  }, [key, tick]);

  return {
    ...state,
    reload: () => setTick((value) => value + 1),
    setData: (data: T) => setState({ data, loading: false, error: null }),
  };
}
