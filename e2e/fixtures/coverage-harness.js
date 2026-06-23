const COVERAGE_HARNESS_PATH = '/__e2e-coverage-harness.html';

const COVERAGE_HARNESS_HTML = `<!doctype html>
<html>
  <head>
    <title>E2E Coverage Harness</title>
    <script type="module">
      import RefreshRuntime from "/@react-refresh";
      RefreshRuntime.injectIntoGlobalHook(window);
      window.$RefreshReg$ = () => {};
      window.$RefreshSig$ = () => (type) => type;
      window.__vite_plugin_react_preamble_installed__ = true;
    </script>
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>`;

export async function gotoCoverageHarness(page) {
  await page.route(`**${COVERAGE_HARNESS_PATH}`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: COVERAGE_HARNESS_HTML,
    })
  );
  await page.goto(COVERAGE_HARNESS_PATH, { waitUntil: 'domcontentloaded' });
}
