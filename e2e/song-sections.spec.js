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
