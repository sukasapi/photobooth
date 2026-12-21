export function pindah(jalur: string) {
  history.pushState(null, '', jalur);
  dispatchEvent(new PopStateEvent('popstate'));
}
