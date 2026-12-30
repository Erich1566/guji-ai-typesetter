// Optional. Run from the repository with Playwright and its Chromium installed.
// No external requests, profiles, API credentials or hosted preview needed.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

async function run() {
  const output = await fs.mkdtemp(path.join(require('node:os').tmpdir(), 'guji-'));
  console.log('验收输出目录', output);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined });
  try {
    const page = await browser.newPage({ acceptDownloads:true, hasTouch:true });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route(/^https?:/, route => route.abort());
    await page.goto(pathToFileURL(path.resolve('index.html')).href);
    await page.waitForSelector('#bookSpreadWrapper canvas');
    const capture = async (width, height) => {
      await page.setViewportSize({width,height});
      await page.waitForFunction(() => {
        const view = document.getElementById('stageViewport');
        const sheet = document.getElementById('stageScaleFrame');
        return sheet.offsetWidth > 0 && sheet.offsetWidth <= view.clientWidth;
      });
      const overflow = await page.evaluate(() =>
        ['body','.masthead-inner','.sources','#expertSubTabsBar','.proof-toolbar','.stage-footer','#leftPaneScrollArea']
          .filter(selector => {
            const el = document.querySelector(selector);
            return el.scrollWidth > el.clientWidth + 1;
          }));
      assert.deepEqual(overflow, [], `${width}px 横向溢出：${overflow}`);
      await page.screenshot({path:path.join(output, `studio-${width}.png`)});
    };
    await capture(1440,900);
    await page.click('[data-density="7,14"]');
    await page.waitForFunction(() => document.querySelector('#badgeHangkuan').textContent.includes('7 行'));
    for (const width of [1024, 768, 390, 320]) await capture(width,844);
    const sheet = page.locator('#bookSpreadWrapper canvas');
    const before = await sheet.boundingBox();
    const view = await page.locator('#stageViewport').boundingBox();
    const x = Math.round(view.x + view.width * 0.65);
    const y = Math.round(view.y + view.height / 2);
    await page.touchscreen.tap(x,y);
    await page.touchscreen.tap(x,y);
    const after = await sheet.boundingBox();
    assert.ok(after.width > view.width);
    const ratio = after.width / before.width;
    assert.ok(Math.abs(after.x + (x - before.x) * ratio - x) <= 2);
    assert.ok(Math.abs(after.y + (y - before.y) * ratio - y) <= 2);
    await page.touchscreen.tap(x,y);
    await page.touchscreen.tap(x,y);
    assert.equal((await sheet.boundingBox()).width,before.width);
    await page.click('#btnNextLeaf');
    assert.equal(await page.getAttribute('#btnViewLeftHalf','aria-pressed'), 'true');
    assert.equal(await page.inputValue('#inputJumpLeafNum'), '1');
    await page.click('#btnPrevLeaf');
    await page.click('#btnMobileShowPreview');
    assert.equal(await page.isVisible('#studioLeftPane'),false);
    await capture(1280,800);
    assert.equal(await page.isVisible('#studioLeftPane'),true);
    await page.setInputFiles('#inputImportDocFile', {
      name:'试排.txt', mimeType:'text/plain', buffer:Buffer.from('[卷标:上]甲【注】\n[卷标:下]乙')
    });
    await page.waitForFunction(() => document.getElementById('inputBookTitle').value === '试排');
    await page.click('#btnSplitLocal');
    assert.equal(await page.locator('[data-slicer-row]').count(), 2);
    await page.click('#btnSlicerCancel');
    await page.click('#btnExportPdf');
    await page.selectOption('#selectPdfRange', 'custom');
    await page.fill('#inputPdfEndLeaf','3');
    assert.ok(await page.isDisabled('#btnExportModeSpread'));
    await page.selectOption('#selectPdfRange', 'current_leaf');
    const download = async selector => {
      const [file] = await Promise.all([page.waitForEvent('download'), page.click(selector)]);
      const target = path.join(output, file.suggestedFilename());
      await file.saveAs(target);
      return fs.readFile(target);
    };
    const pdf = await download('#btnExportModeHalf');
    assert.equal(pdf.subarray(0,4).toString(), '%PDF');
    assert.match(pdf.toString('latin1'), /\/Count 2\b/);
    await page.click('#btnMoreExportMenu');
    await page.click('#btnExportPng');
    const [right,left] = await Promise.all([
      ...['右半叶','左半叶'].map(side => page.waitForEvent('download', {
        predicate:file => file.suggestedFilename().includes(side)
      })),
      page.click('#btnExportModeHalf')
    ]);
    for (const file of [right,left]) {
      const target = path.join(output, file.suggestedFilename());
      await file.saveAs(target);
      const bytes = await fs.readFile(target);
      assert.equal(bytes.readUInt32BE(16),1070);
      assert.equal(bytes.readUInt32BE(20),1536);
    }
    await page.click('#btnViewPaiji');
    await page.click('#btnMoreExportMenu');
    await page.click('#btnExportPng');
    assert.equal(await page.isVisible('#btnExportModeHalf'),false);
    const png = await download('#btnExportModeSpread');
    assert.equal(png.readUInt32BE(16),1884);
    const source = page.locator('#textareaSource');
    await source.fill('學𠀀。\n[换叶]\n学𠀀。');
    await source.press('Control+f');
    const find = page.locator('#inputFindText');
    await find.fill('𠀀。');
    await find.press('Shift+Enter');
    assert.match(await page.textContent('#findMatchCount'),/2 \/ 2.*第2叶/);
    assert.equal(await page.inputValue('#inputJumpLeafNum'),'2');
    assert.equal(await page.textContent('#findContext mark'),'𠀀。');
    await page.screenshot({path:path.join(output,'source-search.png')});
    await find.press('Enter');
    assert.equal(await source.evaluate(el => el.selectionStart),1);
    await page.fill('#inputReplaceText','$&');
    await page.click('#btnReplaceAll');
    assert.equal(await source.inputValue(),'學$&\n[换叶]\n学$&');
    await page.keyboard.press('Escape');
    await source.press('Control+z');
    assert.equal(await source.inputValue(),'學𠀀。\n[换叶]\n学𠀀。');
    await page.setInputFiles('#inputImportDocFile', {
      name:'损坏.guji.json', mimeType:'application/json', buffer:Buffer.from('{"sourceText":"勿写入","showEar":"false"}')
    });
    await page.waitForFunction(() => document.getElementById('toastMsg').textContent.includes('showEar'));
    assert.equal(await source.inputValue(),'學𠀀。\n[换叶]\n学𠀀。');
    await source.press('Control+Shift+z');
    assert.equal(await source.inputValue(),'學$&\n[换叶]\n学$&');
    await page.reload();
    await page.waitForFunction(() => document.getElementById('autoSaveBadge').textContent.includes('恢复'));
    assert.equal(await source.inputValue(),'學$&\n[换叶]\n学$&');

    const focused = () => page.evaluate(() => document.activeElement.id);
    await page.focus('#tabBtnStudio');
    await page.keyboard.press('End');
    assert.equal(await focused(),'tabBtnAnatomy');
    assert.equal(await page.inputValue('#inputJumpLeafNum'),'1');
    await page.focus('#btnModeQuick');
    await page.keyboard.press('ArrowRight');
    assert.equal(await focused(),'subTabBtnText');
    await page.keyboard.press('Enter');
    assert.equal(await page.getAttribute('#subTabBtnText','aria-selected'),'true');
    await page.focus('#btnMoreExportMenu');
    await page.keyboard.press('ArrowUp');
    assert.equal(await focused(),'btnShortcuts');
    await page.keyboard.press('Enter');
    await page.waitForSelector('#modalShortcuts[open]');
    assert.equal(await focused(),'btnCloseShortcuts');
    await page.keyboard.press('End');
    assert.equal(await page.inputValue('#inputJumpLeafNum'),'1');
    await page.screenshot({path:path.join(output,'shortcuts.png')});
    await page.keyboard.press('Escape');
    await page.waitForSelector('#modalShortcuts',{state:'hidden'});
    assert.equal(await focused(),'btnMoreExportMenu');

    await source.fill('春'.repeat(50000));
    await page.waitForFunction(() => Number(document.getElementById('inputJumpLeafNum').max) > 24);
    await page.click('#btnViewAllLeaves');
    const first = await page.waitForSelector('button[data-jump-single="0"]');
    await page.locator('#btnLoadMoreLeaves').evaluate(button => button.click());
    await page.waitForSelector('button[data-jump-single="23"]');
    assert.ok(await first.evaluate(button => button.isConnected));
    await page.locator('button[data-jump-single="12"]').press('Enter');
    assert.equal(await page.inputValue('#inputJumpLeafNum'),'13');
    assert.equal(await focused(),'stageViewport');
    assert.deepEqual(errors,[]);
  } finally {
    await browser.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
