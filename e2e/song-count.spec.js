const {test,expect} = require('./support/app');

test('a fixed song count is saved per song and is outside its sections',async({app,page})=>{
  await page.getByLabel('カウントのBPM',{exact:true}).fill('179');
  await page.getByLabel('カウントのBPM',{exact:true}).press('Tab');
  await page.getByLabel('カウントの拍数',{exact:true}).fill('6');
  await page.getByLabel('カウントの拍数',{exact:true}).press('Tab');
  expect((await app.exportDoc()).countIn).toEqual({beats:6,bpm:179});
  await expect(page.locator('.section-header')).toHaveCount(1);
  await app.click('songAdd');
  await expect(page.getByLabel('カウントの拍数',{exact:true})).toHaveValue('0');
  await page.getByLabel('編集する曲',{exact:true}).selectOption('0');
  await expect(page.getByLabel('カウントの拍数',{exact:true})).toHaveValue('6');
  await expect(page.getByLabel('カウントのBPM',{exact:true})).toHaveValue('179');
  await app.loadFixture('01-plain');
  await expect(page.getByLabel('カウントの拍数',{exact:true})).toHaveValue('0');
});

test('whole playback counts first, can be cancelled, and section playback skips counting',async({app,page})=>{
  await page.getByLabel('直接入力',{exact:true}).fill('250');
  await page.getByLabel('直接入力',{exact:true}).press('Tab');
  await page.getByLabel('カウントのBPM',{exact:true}).fill('250');
  await page.getByLabel('カウントのBPM',{exact:true}).press('Tab');
  await page.getByLabel('カウントの拍数',{exact:true}).fill('4');
  await page.getByLabel('カウントの拍数',{exact:true}).press('Tab');
  await app.click('pbPlay');
  await expect(page.locator('#statusText')).toContainText('カウント');
  await expect(page.getByLabel('カウントの拍数',{exact:true})).toBeDisabled();
  await app.click('pbPlay');
  await expect(page.locator('#statusText')).toHaveText('停止中');
  await expect(page.getByLabel('カウントの拍数',{exact:true})).toBeEnabled();
  await app.click('pbPlay');
  await expect(page.locator('body')).toHaveClass(/running/,{timeout:5000});
  await app.click('pbPlay');
  await page.getByRole('button',{name:'区間再生',exact:true}).click();
  await expect(page.locator('body')).toHaveClass(/running/);
  await expect(page.locator('#statusText')).not.toContainText('カウント');
  await page.locator('.section-header').getByRole('button',{name:'停止',exact:true}).click();
});


test('practice mode shows the count separately and can stop it',async({app,page})=>{
  await page.getByLabel('カウントの拍数',{exact:true}).fill('8');
  await page.getByLabel('カウントの拍数',{exact:true}).press('Tab');
  await app.click('pbPlay');
  await expect(page.locator('#countProgress')).toBeVisible();
  await app.click('fsBtn');
  await expect(page.locator('#fsRep')).toContainText('カウント');
  await expect(page.locator('#fsPlaySub')).toHaveText('停止');
  await app.click('fsPlay');
  await expect(page.locator('#fsPlaySub')).toHaveText('再生');
  await app.click('fsClose');
  await expect(page.locator('#countProgress')).toBeHidden();
});
