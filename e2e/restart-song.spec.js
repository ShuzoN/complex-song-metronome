const {test,expect}=require('./support/app');
async function setup(app){
  await app.loadYaml(`name: 曲頭再生\ntempo: 250\ncountIn:\n  beats: 8\n  bpm: 120\nsections:\n  - id: a\n    name: Aメロ\n  - id: b\n    name: Bメロ\ngroups:\n  - sectionId: a\n    repeat: 8\n    pattern: [4/4]\n  - sectionId: b\n    repeat: 8\n    pattern: [4/4]\n`);
}
test('normal playback restarts from the count even when a later section is selected or playing',async({app,page})=>{
  await setup(app);
  await page.locator('.section-region').nth(1).click({position:{x:3,y:3}});
  await app.click('pbPlay');
  await expect(page.locator('#groups .group').nth(1)).toHaveClass(/playing/);
  await app.click('pbRestart');
  await expect(page.locator('.song-count')).toHaveClass(/playing/);
  await expect(page.locator('#sectionStartLabel')).toHaveText('再生開始：曲の先頭');
  await app.click('pbPlay');
  await expect(page.locator('body')).not.toHaveClass(/running/);
  await app.click('pbRestart');
  await expect(page.locator('.song-count')).toHaveClass(/playing/);
  await app.click('pbPlay');
});
test('practice mode restarts from the beginning without leaving fullscreen',async({app,page})=>{
  await setup(app);
  await app.click('fsBtn');
  await page.locator('#fsTimeline .fs-seg').nth(2).click();
  await app.click('fsPlay');
  await expect(page.locator('#fsTimeline .fs-seg.cur .fs-lbl')).toHaveText('Bメロ');
  await app.click('fsRestart');
  await expect(page.locator('#fsTimeline .fs-seg.cur .fs-lbl')).toHaveText('カウント');
  await expect(page.locator('#fsOverlay')).toBeVisible();
  await app.click('fsPlay');
  await app.click('fsRestart');
  await expect(page.locator('#fsTimeline .fs-seg.cur .fs-lbl')).toHaveText('カウント');
  await app.click('fsPlay');await app.click('fsClose');
});
