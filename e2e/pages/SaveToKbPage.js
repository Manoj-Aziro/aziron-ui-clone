// @ts-check
/** @typedef {import('@playwright/test').Page} Page */

export class SaveToKbPage {
  /** @param {Page} page */
  constructor(page) {
    this.page = page;
    this.section        = page.getByTestId('save-to-khub-section');
    this.toggle         = page.getByRole('switch', { name: 'Save to Knowledge Hub' });
    this.fileCount      = page.getByTestId('save-to-khub-file-count');
    this.selectAllFiles = page.getByTestId('kb-select-all-files');
    this.hubTrigger     = page.getByTestId('save-to-kb-hub-trigger');
    this.hubName      = page.getByTestId('save-to-kb-hub-name');
    this.hubSearch    = page.getByTestId('kb-hub-selector-search');
    this.hubList      = page.getByTestId('kb-hub-selector-list');
    this.createHubBtn = page.getByTestId('kb-hub-selector-create-btn');
    this.hubNameInput = page.getByTestId('kb-hub-name-input');
    this.createSubmit = page.getByTestId('kb-hub-create-submit');
    this.createCancel = page.getByTestId('kb-hub-create-cancel');
  }

  /** Hub list item button by hub ID */
  hubItem(hubId) {
    return this.page.getByTestId(`kb-hub-item-${hubId}`);
  }

  /** File checkbox rendered by FilePreviewThumbnail when kbEnabled=true */
  fileCheckbox(fileName) {
    return this.page.getByRole('checkbox', { name: `Select ${fileName}` });
  }
}
