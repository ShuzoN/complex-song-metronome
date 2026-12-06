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

test('whole playback lights the count beats before the song and section playback skips it',async({app,page})=>{
  await page.getByLabel('カウントの拍数',{exact:true}).fill('8');
  await page.getByLabel('カウントの拍数',{exact:true}).press('Tab');
  await app.click('pbPlay');
  await expect(page.locator('.song-count')).toHaveClass(/playing/);
  await expect(page.locator('#countPulse .pdot.on')).toHaveCount(1);
  await app.click('pbPlay');
  await expect(page.locator('.song-count')).not.toHaveClass(/playing/);
  await expect(page.locator('#countPulse .pdot.on')).toHaveCount(0);
  await page.getByRole('button',{name:'区間再生',exact:true}).click();
  await expect(page.locator('#groups .group.playing')).toHaveCount(1);
  await expect(page.locator('.song-count')).not.toHaveClass(/playing/);
  await page.locator('.section-header').getByRole('button',{name:'停止',exact:true}).click();
});

test('practice mode starts with count tiles, highlights beats, and continues into the section',async({app,page})=>{
  await page.getByLabel('カウントの拍数',{exact:true}).fill('4');
  await page.getByLabel('カウントの拍数',{exact:true}).press('Tab');
  await page.getByLabel('カウントのBPM',{exact:true}).fill('120');
  await page.getByLabel('カウントのBPM',{exact:true}).press('Tab');
  await app.click('fsBtn');
  await expect(page.locator('#fsTimeline .fs-lbl').first()).toHaveText('カウント');
  await expect(page.locator('#fsTrack .fs-gsep-name').first()).toHaveText('カウント');
  await app.click('fsPlay');
  await expect(page.locator('#fsTimeline .fs-seg.cur .fs-lbl')).toHaveText('カウント');
  await expect(page.locator('#fsBeats .on')).toHaveCount(1);
  await expect(page.locator('#fsMeter')).toContainText('120 bpm');
  await expect(page.locator('#fsTimeline .fs-seg.cur .fs-lbl')).not.toHaveText('カウント',{timeout:5000});
  await app.click('fsPlay');
  await expect(page.locator('#fsPlaySub')).toHaveText('再生');
  await page.locator('#fsTimeline .fs-seg').nth(1).click();
  await expect(page.locator('#fsTimeline .fs-seg.cur .fs-lbl')).not.toHaveText('カウント');
  await app.click('fsClose');
  await expect(page.getByText('0拍でカウントなし・曲本体とは別のBPM',{exact:true})).toHaveCount(0);
});
