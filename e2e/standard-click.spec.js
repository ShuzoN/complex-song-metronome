const {test,expect}=require('./support/app');

test('standard click toggle is shared with practice mode and preserves song settings',async({app,page})=>{
  await app.loadYaml(`name: 標準クリック確認\ntempo: 120\ngroups:\n  - repeat: 8\n    pattern:\n      - meter: 3/4\n        accents: [1]\n        muted: [0, 2]\n`);
  const before=await app.exportDoc();
  const toggle=page.locator('[data-standard-click]').first();
  await expect(toggle).toHaveAttribute('aria-pressed','false');
  await toggle.click();
  await expect(toggle).toHaveText('標準クリック ON');
  await app.click('pbPlay');
  await expect(page.locator('body')).toHaveClass(/running/);
  await app.click('fsBtn');
  const fsToggle=page.locator('#fsOverlay [data-standard-click]');
  await expect(fsToggle).toHaveAttribute('aria-pressed','true');
  await fsToggle.click();
  await expect(fsToggle).toHaveText('標準クリック OFF');
  await expect(page.locator('body')).toHaveClass(/running/);
  await app.click('fsPlay');
  await app.click('fsClose');
  await expect(toggle).toHaveAttribute('aria-pressed','false');
  expect(await app.exportDoc()).toEqual(before);
});
