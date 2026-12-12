import { Capacitor } from '@capacitor/core'

/** True inside the Capacitor Android/iOS shell, false in a normal browser. */
export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform()
}

export function platformName(): 'android' | 'ios' | 'web' {
  const platform = Capacitor.getPlatform()
  if (platform === 'android' || platform === 'ios') return platform
  return 'web'
}

/** True when the browser/WebView explicitly reports no network connection. */
export function isDeviceOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false
}
