import { sk } from '~/i18n/sk'

// #318 (C-30): the quick search dialog is rendered once (admin layout);
// every trigger — the bar's button, the sidebar's, Ctrl/⌘+K — opens it
// through this shared state.
export function useAdminSearch() {
  const open = useState('admin-search-open', () => false)
  const shortcut = useState<string>('admin-search-shortcut', () => sk.operatorBar.search.shortcut)
  return { open, shortcut, show: () => (open.value = true) }
}
