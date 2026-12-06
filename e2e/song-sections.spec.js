const {test,expect} = require('./support/app');

test('independent sections own rhythm groups and export their playback order',async({app,page})=>{
  await page.getByLabel('区間名',{exact:true}).fill('Aメロ');
  await page.getByLabel('区間名',{exact:true}).press('Tab');
  await page.getByRole('button',{name:'＋ リズムグループ',exact:true}).click();
  await expect(page.locator('.group')).toHaveCount(2);
  await expect(page.getByLabel('リズムグループ名',{exact:true})).toHaveCount(0);
  await expect(page.getByLabel('所属する区間',{exact:true})).toHaveCount(0);
  await page.locator('#addGroupBtn').click();
  await page.getByLabel('区間名',{exact:true}).nth(1).fill('Aメロ');
  await page.getByLabel('区間名',{exact:true}).nth(1).press('Tab');
  await expect(page.locator('.section-header')).toHaveCount(2);
  let doc=await app.exportDoc();
  expect(doc.sections.map(x=>x.name)).toEqual(['Aメロ','Aメロ']);
  expect(doc.groups.map(x=>x.sectionId)).toEqual(['section-1','section-1','section-2']);
  await page.locator('.section-header').nth(1).getByRole('button',{name:'↑',exact:true}).click();
  doc=await app.exportDoc();
  expect(doc.groups.map(x=>x.sectionId)).toEqual(['section-1','section-2','section-2']);
  const first=page.locator('.section-header').first();
  await first.getByRole('button',{name:'区間再生',exact:true}).click();
  await expect(first.getByRole('button',{name:'停止',exact:true})).toBeVisible();
  await first.getByRole('button',{name:'停止',exact:true}).click();
  await first.getByRole('button',{name:'∞ 区間無限再生',exact:true}).click();
  await expect(first.getByRole('button',{name:'停止',exact:true})).toBeVisible();
  await first.getByRole('button',{name:'停止',exact:true}).click();
});

test('rhythm cards have no names, move between sections, and practice headings show sections only',async({app,page})=>{
  await page.getByLabel('区間名',{exact:true}).fill('Aメロ');
  await page.getByLabel('区間名',{exact:true}).press('Tab');
  await page.getByRole('button',{name:'＋ リズムグループ',exact:true}).click();
  await page.locator('#addGroupBtn').click();
  await page.getByLabel('区間名',{exact:true}).nth(1).fill('Bメロ');
  await page.getByLabel('区間名',{exact:true}).nth(1).press('Tab');
  await expect(page.locator('.group .g-name,.group .g-title')).toHaveCount(0);
  const doc=await app.exportDoc();
  const target=doc.sections[0].id;
  // Runtime IDs are intentionally independent of serialized IDs; select by the visible section name.
  const move=page.getByLabel('別の区間へ移動',{exact:true});
  const option=await move.locator('option').filter({hasText:'Aメロ'}).getAttribute('value');
  await move.selectOption(option);
  const moved=await app.exportDoc();
  expect(moved.groups.filter(g=>g.sectionId===target)).toHaveLength(3);
  await app.click('fsBtn');
  await expect(page.locator('#fsTimeline .fs-lbl')).toHaveText(['Aメロ','Bメロ']);
  await expect(page.locator('#fsTrack .fs-gsep-name')).toHaveText(['Aメロ']);
  await expect(page.locator('#fsTrack .fs-group-region')).toHaveCount(1);
  await expect(page.locator('#fsTrack .fs-fbar')).toHaveCount(3);
  await page.getByRole('button',{name:'Aメロの先頭へ移動',exact:true}).click();
  await expect(page.locator('#fsTimeline .fs-seg.cur .fs-lbl')).toHaveText('Aメロ');
  await app.click('fsClose');
});

test('practice section headings select without autoplay and progress counts section bars',async({app,page})=>{
  await page.getByLabel('区間名',{exact:true}).fill('Aメロ');
  await page.getByLabel('区間名',{exact:true}).press('Tab');
  await page.getByRole('button',{name:'＋ リズムグループ',exact:true}).click();
  await app.click('addGroupBtn');
  await page.getByLabel('区間名',{exact:true}).nth(1).fill('Bメロ');
  await page.getByLabel('区間名',{exact:true}).nth(1).press('Tab');
  await app.click('fsBtn');
  await page.locator('#fsTimeline .fs-seg').first().click();
  await expect(page.locator('#fsPlaySub')).toHaveText('再生');
  await expect(page.locator('#fsTimeline .fs-seg.cur .fs-lbl')).toHaveText('Aメロ');
  await expect(page.locator('#fsRep')).toHaveText('1 / 16 小節');
  await expect(page.locator('#fsTrack .fs-gsep-name')).toHaveText(['Aメロ','Bメロ']);
  await app.click('fsPlay');
  await expect(page.locator('#fsPlaySub')).toHaveText('停止');
  await page.locator('#fsTimeline .fs-seg').nth(1).click();
  await expect(page.locator('#fsPlaySub')).toHaveText('再生');
  await expect(page.locator('#fsTimeline .fs-seg.cur .fs-lbl')).toHaveText('Bメロ');
  await expect(page.locator('#fsRep')).toHaveText('1 / 8 小節');
  await app.click('fsClose');
});
