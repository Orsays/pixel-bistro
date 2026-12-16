// Bus d'événements minimal : découple gameplay / audio / UI / histoire.
type Fn = (payload?: any) => void;
const map = new Map<string, Set<Fn>>();

export const bus = {
  on(evt: string, fn: Fn) {
    if (!map.has(evt)) map.set(evt, new Set());
    map.get(evt)!.add(fn);
    return () => map.get(evt)!.delete(fn);
  },
  emit(evt: string, payload?: any) {
    map.get(evt)?.forEach((f) => f(payload));
    map.get("*")?.forEach((f) => f({ evt, payload }));
  },
  clear() { map.clear(); },
};
