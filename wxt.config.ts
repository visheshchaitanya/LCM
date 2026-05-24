import { defineConfig } from 'wxt';

// See https://wxt.dev/api/config.html
export default defineConfig({
  extensionApi: 'chrome',
  modules: ['@wxt-dev/module-react'],
  vite: () => ({
    plugins: [],
  }),
  manifest: {
    permissions: ['storage', 'cookies', 'tabs', 'activeTab'],
    host_permissions: ['*://*.linkedin.com/*'],
    action: {
      default_popup: 'popup/index.html',
    },
  },
});
