import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const root = 'https://demo-test.invalid/mestizo-inventory-demo/';
const types = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.json':'application/json'};
const browser = await chromium.launch({
  executablePath:process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  args:['--no-sandbox'],
});
try {
  const page = await browser.newPage({viewport:{width:390,height:844}});
  const thirdParty=[];
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(!url.href.startsWith(root)) { thirdParty.push(url.href); await route.abort(); return; }
    const file=resolve('docs',url.href.slice(root.length)||'index.html');
    try { await route.fulfill({body:await readFile(file),contentType:types[extname(file)]}); }
    catch { await route.fulfill({status:404}); }
  });
  page.on('dialog',dialog=>dialog.accept());
  const click = name => page.getByRole('button',{name,exact:true}).click();
  const wait = name => page.getByRole('heading',{name,exact:true}).waitFor();
  const selectRole = role => page.getByLabel('Choose a demo role',{exact:true}).selectOption(role);
  const part = name => page.locator('article').filter({has:page.getByRole('heading',{name,exact:true})})
    .getByRole('button',{name:'Open section',exact:true}).click();
  await page.goto(root);
  await page.getByText('Demonstration version',{exact:true}).waitFor();
  await click('Administrator');
  await click('Restaurant setup');
  await page.locator('main').getByRole('button',{name:'Add department',exact:true}).waitFor();
  await selectRole('manager');
  await part('Main Bar');
  await page.locator('select[name=assignee]').selectOption('employee');
  await click('Assign');
  await page.getByText('Demo Employee',{exact:true}).first().waitFor();
  await selectRole('employee');
  assert.equal(await page.getByRole('button',{name:'Reports',exact:true}).count(),0);
  async function countSection(section,id,value) {
    await part(section);
    await click('Start counting');
    const field=page.locator('[data-count="'+id+'"]');
    await field.fill(value);
    await field.blur();
    await page.getByText('All counts saved',{exact:true}).waitFor();
    await click('Submit count');
    await page.getByText('Submitted',{exact:true}).waitFor();
    await click('Back to sections');
  }
  await countSection('Main Bar','ember','0');
  await page.reload();
  await part('Main Bar');
  await page.getByText('Submitted',{exact:true}).waitFor();
  assert.equal(await page.getByText('Previous quantity',{exact:true}).count(),0);
  await page.locator('article').filter({hasText:'Ember Orchard Cordial'}).getByText('0',{exact:true}).waitFor();
  await click('Back to sections');
  await countSection('Cellar','sun','6');
  await selectRole('manager');
  for(const section of ['Main Bar','Cellar']) {
    await part(section);
    await click('Start review');
    await click('Approve section');
    await page.getByText('Approved',{exact:true}).waitFor();
    await click('Back to sections');
  }
  await click('Finalise month');
  await page.getByText('Finalised',{exact:true}).waitFor();
  await click('Reports');
  await click('Load');
  const row=page.getByRole('row').filter({hasText:'Ember Orchard Cordial'});
  assert.deepEqual(await row.getByRole('cell').allTextContents(),['Main Bar','Ember Orchard Cordial','0','14','-14']);
  const download=page.waitForEvent('download');
  await click('Export CSV');
  assert.match((await download).suggestedFilename(),/\.csv$/);
  await click('Reset demo');
  await wait('Stock counts');
  await page.getByText('Not started',{exact:true}).first().waitFor();
  assert.deepEqual(thirdParty,[]);
  assert.deepEqual(errors,[]);
  console.log('Passed: Pages subpath, mobile layout, three roles, assignments, saved zero across reload, prior quantity hidden, approvals, finalisation, report, CSV and reset. No third-party requests.');
} finally {
  await browser.close();
}
