import { Capacitor } from '@capacitor/core'

export const isNativeApp = () => Capacitor.isNativePlatform()
export const getNativePlatform = () => Capacitor.getPlatform()

export async function initNativePlatform() {
  if (!isNativeApp()) return

  const [{ StatusBar, Style }, { SplashScreen }, { Keyboard }, { App }, { Browser }, { Network }] = await Promise.all([
    import('@capacitor/status-bar'),
    import('@capacitor/splash-screen'),
    import('@capacitor/keyboard'),
    import('@capacitor/app'),
    import('@capacitor/browser'),
    import('@capacitor/network'),
  ])

  try {
    await StatusBar.setBackgroundColor({ color: '#14532d' })
    await StatusBar.setStyle({ style: Style.Dark })
    await StatusBar.setOverlaysWebView({ overlay: false })
  } catch {}

  try {
    await Keyboard.setResizeMode({ mode: 'body' as any })
  } catch {}

  try {
    await SplashScreen.hide()
  } catch {}

  App.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack) {
      window.history.back()
      return
    }
    const path = window.location.pathname
    if (path === '/' || path === '/login') {
      void App.exitApp()
    } else {
      if (window.history.length > 1) window.history.back()
      else window.location.href = '/'
    }
  })

  App.addListener('appUrlOpen', ({ url }) => {
    try {
      const u = new URL(url)
      if (u.pathname === '/reset-password') {
        window.location.href = u.pathname + u.search + u.hash
      }
    } catch {}
  })

  ;(window as any).__openExternal = async (url: string) => {
    try {
      await Browser.open({ url })
    } catch {
      window.open(url, '_blank', 'noopener,noreferrer')
    }
  }

  const status = await Network.getStatus().catch(() => ({ connected: true }))
  ;(window as any).__nativeNetworkConnected = status.connected
  Network.addListener('networkStatusChange', (s) => {
    ;(window as any).__nativeNetworkConnected = s.connected
    window.dispatchEvent(new CustomEvent('native-network-change', { detail: s }))
  })
}

export async function openExternalUrl(url: string) {
  const fn = (window as any).__openExternal
  if (typeof fn === 'function') return fn(url)
  if (isNativeApp()) {
    try {
      const { Browser } = await import('@capacitor/browser')
      await Browser.open({ url })
      return
    } catch {}
  }
  window.open(url, '_blank', 'noopener,noreferrer')
}
