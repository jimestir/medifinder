import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: '.', workers: 1, outputDir: '../test-results',
  reporter: [['list'], ['html', {outputFolder:'../playwright-report', open:'never'}]],
  use: {
    baseURL: 'http://127.0.0.1:5284', locale:'es-ES',
    channel: process.env.PW_CHANNEL || (process.platform === 'win32' ? 'chrome' : undefined),
    screenshot: 'on', viewport: {width: 1440, height: 1000}
  }
});
