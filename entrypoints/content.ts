import { createRoot } from 'react-dom/client'
import { createElement } from 'react'
import SidebarApp from '../src/sidebar/SidebarApp'

export default defineContentScript({
  matches: ['*://*.linkedin.com/*'],
  cssInjectionMode: 'ui',
  async main(ctx) {
    let ui: ShadowRootContentScriptUi<ReturnType<typeof createRoot>> | null = null
    let shadowHostRef: HTMLElement | null = null

    browser.runtime.onMessage.addListener((message: unknown) => {
      if ((message as { type: string }).type === 'OPEN_SIDEBAR') {
        if (ui && shadowHostRef) {
          // Already mounted — just unhide
          shadowHostRef.style.display = ''
        } else {
          createShadowRootUi(ctx, {
            name: 'linkedin-triage-sidebar',
            position: 'inline',
            anchor: 'body',
            append: 'last',
            onMount(uiContainer: HTMLElement, _shadow: ShadowRoot, shadowHost: HTMLElement) {
              shadowHostRef = shadowHost
              shadowHost.style.cssText = `
                position: fixed;
                top: 0;
                right: 0;
                width: 400px;
                height: 100vh;
                z-index: 99999;
              `
              const root = createRoot(uiContainer)
              root.render(
                createElement(SidebarApp, {
                  onClose: () => {
                    if (shadowHostRef) shadowHostRef.style.display = 'none'
                  },
                }),
              )
              return root
            },
            onRemove(root) {
              root?.unmount()
            },
          }).then((newUi) => {
            ui = newUi
            ui.mount()
          })
        }
      }
      return undefined
    })
  },
})
