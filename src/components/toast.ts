// Tiny toast bus (old showToast). The <Toast/> component shows the latest message.
type Fn = (msg: string) => void;
const subs = new Set<Fn>();
export function toast(msg: string): void {
  subs.forEach((f) => f(msg));
}
export function onToast(f: Fn): () => void {
  subs.add(f);
  return () => subs.delete(f);
}
