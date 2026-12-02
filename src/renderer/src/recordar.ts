import { useCallback, useState, type Dispatch, type SetStateAction } from "react";

/**
 * Estado de pantalla que sobrevive al cambiar de pantalla (mientras el programa esté abierto).
 * Funciona como useState, pero guarda el valor bajo una clave: al volver a la pantalla
 * se ven los mismos filtros, la misma página, la pestaña y lo que se estaba digitando.
 */
const memoria = new Map<string, unknown>();

export function useRecordado<T>(clave: string, inicial: T | (() => T)): [T, Dispatch<SetStateAction<T>>] {
  const [valor, setValor] = useState<T>(() => {
    if (memoria.has(clave)) return memoria.get(clave) as T;
    const v = typeof inicial === "function" ? (inicial as () => T)() : inicial;
    memoria.set(clave, v);
    return v;
  });
  // Si cambia la clave (p. ej. otro despacho en Cierre), se toma lo recordado para esa clave
  const [claveActual, setClaveActual] = useState(clave);
  let v = valor;
  if (claveActual !== clave) {
    v = memoria.has(clave) ? (memoria.get(clave) as T) : typeof inicial === "function" ? (inicial as () => T)() : inicial;
    memoria.set(clave, v);
    setClaveActual(clave);
    setValor(v);
  }
  const set = useCallback<Dispatch<SetStateAction<T>>>((nuevo) => {
    const previo = (memoria.has(clave) ? memoria.get(clave) : v) as T;
    const resultado = typeof nuevo === "function" ? (nuevo as (p: T) => T)(previo) : nuevo;
    memoria.set(clave, resultado);
    setValor(resultado);
  }, [clave]); // eslint-disable-line react-hooks/exhaustive-deps
  return [v, set];
}

/** Olvida lo recordado cuyas claves empiezan por el prefijo (p. ej. al guardar un formulario). */
export function olvidar(prefijo: string) {
  for (const k of [...memoria.keys()]) if (k.startsWith(prefijo)) memoria.delete(k);
}

/** ¿Hay algo recordado con esta clave? */
export function recordado(clave: string): boolean {
  return memoria.has(clave);
}
