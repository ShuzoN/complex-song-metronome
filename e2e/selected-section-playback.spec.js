const {test,expect} = require('./support/app');

async function setup(app,page){
  await app.loadYaml(`name: 選択再生\ntempo: 250\ncountIn:\n  beats: 8\n  bpm: 120\nsections:\n  - id: a\n    name: Aメロ\n  - id: b\n    name: Bメロ\n  - id: c\n    name: サビ\ngroups:\n  - sectionId: a\n    repeat: 8\n    pattern: [4/4]\n  - sectionId: b\n    repeat: 1\n    pattern: [4/4]\n  - sectionId: c\n    repeat: 8\n    pattern: [4/4]\n`);
}

test('clicking a section sets whole playback start and continues to following sections',async({app,page})=>{
  await setup(app,page);
  await page.locator('.section-header').nth(1).click({position:{x:5,y:5}});
  await expect(page.locator('#sectionStartLabel')).toHaveText('再生開始：Bメロ');
  await expect(page.locator('.section-header.selected')).toHaveCount(1);
  await expect(page.locator('body')).not.toHaveClass(/running/);
  await app.click('pbPlay');
  await expect(page.locator('#groups .group').nth(1)).toHaveClass(/playing/);
  await expect(page.locator('.song-count')).not.toHaveClass(/playing/);
  await expect(page.locator('#groups .group').nth(2)).toHaveClass(/playing/,{timeout:5000});
  await page.locator('.section-header').first().click({position:{x:5,y:5}});
  await expect(page.locator('#groups .group').first()).toHaveClass(/playing/);
  await expect(page.locator('#sectionStartLabel')).toHaveText('再生開始：Aメロ');
  await app.click('pbPlay');
  await app.click('sectionStartReset');
  await expect(page.locator('#sectionStartLabel')).toHaveText('再生開始：曲の先頭');
  await app.click('pbPlay');
  await expect(page.locator('.song-count')).toHaveClass(/playing/);
  await app.click('pbPlay');
});

test('practice heading selection is also used by whole playback',async({app,page})=>{
  await setup(app,page);
  await app.click('fsBtn');
  await page.locator('#fsTimeline .fs-seg').nth(2).click();
  await expect(page.locator('#fsPlaySub')).toHaveText('再生');
  await app.click('fsClose');
  await expect(page.locator('#sectionStartLabel')).toHaveText('再生開始：Bメロ');
  await app.click('pbPlay');
  await expect(page.locator('#groups .group').nth(1)).toHaveClass(/playing/);
  await app.click('pbPlay');
});

test('the whole section including its rhythm cards and whitespace selects the playback start',async({app,page})=>{
  await setup(app,page);
  const second=page.locator('.section-region').nth(1);
  await second.locator('.group').click({position:{x:5,y:5}});
  await expect(page.locator('#sectionStartLabel')).toHaveText('再生開始：Bメロ');
  await expect(second).toHaveClass(/selected/);
  await page.locator('.section-region').first().click({position:{x:3,y:3}});
  await expect(page.locator('#sectionStartLabel')).toHaveText('再生開始：Aメロ');
  await second.getByRole('button',{name:'＋ リズムグループ',exact:true}).click();
  await expect(page.locator('#sectionStartLabel')).toHaveText('再生開始：Aメロ');
  await second.getByLabel('再生回数',{exact:true}).fill('2');
  await second.getByLabel('再生回数',{exact:true}).press('Tab');
  await expect(page.locator('#sectionStartLabel')).toHaveText('再生開始：Aメロ');
  await second.locator('.group').last().click({position:{x:5,y:5}});
  await app.click('pbPlay');
  await expect(second.locator('.group').first()).toHaveClass(/playing/);
  await app.click('pbPlay');
});
