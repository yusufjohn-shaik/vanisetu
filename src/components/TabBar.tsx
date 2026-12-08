import { BookOpen, FileText, Radio, Settings } from 'lucide-react'
import { hapticTap } from '../lib/haptics'

export type RootView = 'talk' | 'guides' | 'log' | 'settings'

interface TabBarProps {
  active: RootView
  onNavigate: (view: RootView) => void
}

const TABS: Array<{ key: RootView; label: string; icon: typeof Radio }> = [
  { key: 'talk', label: 'Walkie', icon: Radio },
  { key: 'guides', label: 'Guides', icon: BookOpen },
  { key: 'log', label: 'Log', icon: FileText },
  { key: 'settings', label: 'Settings', icon: Settings },
]

export function TabBar({ active, onNavigate }: TabBarProps) {
  return (
    <nav className="tab-bar" aria-label="Main navigation">
      {TABS.map(({ key, label, icon: Icon }) => (
        <button
          key={key}
          type="button"
          className={`tab-btn ${active === key ? 'is-active' : ''}`}
          aria-current={active === key ? 'page' : undefined}
          aria-label={key === 'talk' ? 'Walkie-Talkie' : label}
          onClick={() => {
            void hapticTap('light')
            onNavigate(key)
          }}
        >
          <Icon aria-hidden="true" />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  )
}
