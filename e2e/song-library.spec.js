const {test,expect} = require('./support/app');

test('songs keep independent sections and BPM; files save and load only the selected song',async({app,page})=>{
  await page.getByLabel('曲名',{exact:true}).fill('曲A');
  await page.getByLabel('曲名',{exact:true}).press('Tab');
  await page.getByLabel('直接入力',{exact:true}).fill('179');
  await page.getByLabel('直接入力',{exact:true}).press('Tab');
  await page.getByLabel('区間名',{exact:true}).fill('Aメロ');
  await page.getByLabel('区間名',{exact:true}).press('Tab');
  const first=await app.exportDoc();
  expect(first.name).toBe('曲A');expect(first.songs).toBeUndefined();
  await page.getByRole('button',{name:'＋ 曲を追加',exact:true}).click();
  await expect(page.getByLabel('区間名',{exact:true})).toHaveCount(1);
  await expect(page.getByLabel('直接入力',{exact:true})).toHaveValue('120');
  await page.getByLabel('曲名',{exact:true}).fill('曲B');
  await page.getByLabel('曲名',{exact:true}).press('Tab');
  await page.locator('#addGroupBtn').click();
  await page.getByLabel('編集する曲',{exact:true}).selectOption('0');
  await expect(page.getByLabel('曲名',{exact:true})).toHaveValue('曲A');
  await expect(page.getByLabel('直接入力',{exact:true})).toHaveValue('179');
  await expect(page.getByLabel('区間名',{exact:true})).toHaveValue('Aメロ');
  expect((await app.exportDoc()).songs).toBeUndefined();
  await page.getByLabel('編集する曲',{exact:true}).selectOption('1');
  await expect(page.getByLabel('区間名',{exact:true})).toHaveCount(2);
  await app.loadFixture('02-basic-beat');
  await expect(page.locator('#songSelect option')).toHaveCount(2);
  await page.getByLabel('編集する曲',{exact:true}).selectOption('0');
  await expect(page.getByLabel('曲名',{exact:true})).toHaveValue('曲A');
  await expect(page.getByLabel('区間名',{exact:true})).toHaveValue('Aメロ');
});

test('unsaved edits in another song survive saving the selected song and reloading',async({app,page})=>{
  await page.getByLabel('曲名',{exact:true}).fill('未保存曲');
  await page.getByLabel('曲名',{exact:true}).press('Tab');
  await page.getByRole('button',{name:'＋ 曲を追加',exact:true}).click();
  await app.exportDoc();
  await expect(page.locator('#saveBtn')).toHaveClass(/unsaved/);
  await page.waitForTimeout(400);
  await page.reload();
  await expect(page.locator('#songSelect option')).toHaveCount(2);
  await page.getByLabel('編集する曲',{exact:true}).selectOption('0');
  await expect(page.getByLabel('曲名',{exact:true})).toHaveValue('未保存曲');
});

test('song switching stops playback and restores the song editing history',async({app,page})=>{
  await page.getByRole('button',{name:'＋ リズムグループ',exact:true}).click();
  await expect(page.locator('#groups .group')).toHaveCount(2);
  await page.getByRole('button',{name:'＋ 曲を追加',exact:true}).click();
  await page.getByLabel('編集する曲',{exact:true}).selectOption('0');
  await app.click('undoBtn');
  await expect(page.locator('#groups .group')).toHaveCount(1);
  await app.click('pbPlay');
  await expect(page.locator('body')).toHaveClass(/running/);
  await page.getByLabel('編集する曲',{exact:true}).selectOption('1');
  await expect(page.locator('body')).not.toHaveClass(/running/);
  await expect(page.getByLabel('曲名',{exact:true})).toHaveValue('曲2');
});

test('saved song list is retained after reload without marking saved songs dirty',async({app,page})=>{
  await app.exportDoc();
  await page.getByRole('button',{name:'＋ 曲を追加',exact:true}).click();
  await app.exportDoc();
  await expect(page.locator('#saveBtn')).not.toHaveClass(/unsaved/);
  await page.reload();
  await expect(page.locator('#songSelect option')).toHaveCount(2);
  await expect(page.getByLabel('曲名',{exact:true})).toHaveValue('曲2');
  await expect(page.locator('#saveBtn')).not.toHaveClass(/unsaved/);
});

test('deleting a song selects a remaining song and can be undone',async({app,page})=>{
  await expect(page.locator('#songDelete')).toBeEnabled();
  await page.getByLabel('曲名',{exact:true}).fill('曲A');
  await page.getByLabel('曲名',{exact:true}).press('Tab');
  await page.getByRole('button',{name:'＋ 曲を追加',exact:true}).click();
  await page.getByLabel('曲名',{exact:true}).fill('曲B');
  await page.getByLabel('曲名',{exact:true}).press('Tab');
  await page.getByLabel('直接入力',{exact:true}).fill('179');
  await page.getByLabel('直接入力',{exact:true}).press('Tab');
  await app.click('songDelete');
  await expect(page.locator('#songSelect option')).toHaveCount(1);
  await expect(page.getByLabel('曲名',{exact:true})).toHaveValue('曲A');
  await expect(page.locator('#songDelete')).toBeEnabled();
  await app.click('songRestore');
  await expect(page.locator('#songSelect option')).toHaveCount(2);
  await expect(page.getByLabel('曲名',{exact:true})).toHaveValue('曲B');
  await expect(page.getByLabel('直接入力',{exact:true})).toHaveValue('179');
  await app.click('pbPlay');
  await expect(page.locator('body')).toHaveClass(/running/);
  await app.click('songDelete');
  await expect(page.locator('body')).not.toHaveClass(/running/);
  await expect(page.getByLabel('曲名',{exact:true})).toHaveValue('曲A');
  await app.exportDoc();
  await page.reload();
  await expect(page.locator('#songSelect option')).toHaveCount(1);
  await expect(page.locator('#songDelete')).toBeEnabled();
});


test('deleting the last song resets to the add-song defaults and undo replaces the default song',async({app,page})=>{
  await page.getByLabel('曲名',{exact:true}).fill('削除前');
  await page.getByLabel('曲名',{exact:true}).press('Tab');
  await page.getByLabel('直接入力',{exact:true}).fill('179');
  await page.getByLabel('直接入力',{exact:true}).press('Tab');
  await app.click('addGroupBtn');
  await app.click('songDelete');
  await expect(page.locator('#songSelect option')).toHaveCount(1);
  await expect(page.getByLabel('曲名',{exact:true})).toHaveValue('曲1');
  await expect(page.getByLabel('直接入力',{exact:true})).toHaveValue('120');
  await expect(page.getByLabel('区間名',{exact:true})).toHaveCount(1);
  await expect(page.locator('#groups .group')).toHaveCount(1);
  const reset=await app.exportDoc();
  expect(reset.groups[0].repeat).toBe(8);
  expect(reset.groups[0].pattern).toEqual(['4/4']);
  await app.click('songRestore');
  await expect(page.locator('#songSelect option')).toHaveCount(1);
  await expect(page.getByLabel('曲名',{exact:true})).toHaveValue('削除前');
  await expect(page.getByLabel('直接入力',{exact:true})).toHaveValue('179');
  await expect(page.getByLabel('区間名',{exact:true})).toHaveCount(2);
});

test('a saved single song keeps its name, BPM, sections and clean state after reload',async({app,page})=>{
  await page.getByLabel('曲名',{exact:true}).fill('保存済みの1曲');
  await page.getByLabel('曲名',{exact:true}).press('Tab');
  await page.getByLabel('直接入力',{exact:true}).fill('179');
  await page.getByLabel('直接入力',{exact:true}).press('Tab');
  await page.getByLabel('区間名',{exact:true}).fill('Aメロ');
  await page.getByLabel('区間名',{exact:true}).press('Tab');
  await app.exportDoc();
  await expect(page.locator('#saveBtn')).not.toHaveClass(/unsaved/);
  await page.reload();
  await expect(page.getByLabel('曲名',{exact:true})).toHaveValue('保存済みの1曲');
  await expect(page.getByLabel('直接入力',{exact:true})).toHaveValue('179');
  await expect(page.getByLabel('区間名',{exact:true})).toHaveValue('Aメロ');
  await expect(page.locator('#saveBtn')).not.toHaveClass(/unsaved/);
});

test('an imported single song remains available after reload',async({app,page})=>{
  await app.loadFixture('02-basic-beat');
  const before=await app.exportDoc();
  await page.reload();
  await expect(page.getByLabel('曲名',{exact:true})).toHaveValue(before.name);
  await expect(page.getByLabel('直接入力',{exact:true})).toHaveValue(String(before.tempo));
  expect(await app.exportDoc()).toEqual(before);
});

test('reload immediately after an edit flushes the latest song data',async({app,page})=>{
  await page.getByLabel('曲名',{exact:true}).fill('更新直前の曲');
  await page.reload();
  await expect(page.getByLabel('曲名',{exact:true})).toHaveValue('更新直前の曲');
});
