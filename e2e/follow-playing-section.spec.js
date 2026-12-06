const {test,expect} = require('./support/app');

test('whole playback scrolls to the current section when it changes, without following every beat',async({app,page})=>{
  let text='name: スクロール確認\ntempo: 250\nsections:\n';
  for(let i=0;i<9;i++)text+=`  - id: s${i}\n    name: 区間${i}\n`;
  text+='groups:\n';
  for(let i=0;i<9;i++)text+=`  - sectionId: s${i}\n    repeat: ${i===0 ? 8 : i===1 ? 1 : 8}\n    pattern: [4/4]\n`;
  await app.loadYaml(text);
  await page.locator('.section-region').nth(1).click({position:{x:3,y:3}});
  await app.click('pbPlay');
  await expect(page.locator('#groups .group').nth(2)).toHaveClass(/playing/,{timeout:5000});
  // Wait for the smooth scroll to settle and verify the section header is visible in the content pane.
  await expect.poll(()=>page.locator('.section-region').nth(2).evaluate(el=>{
    const r=el.getBoundingClientRect(), c=el.closest('.content').getBoundingClientRect();
    return r.top>=c.top-1 && r.top<c.top+40;
  })).toBe(true);
  const before=await page.locator('.content').evaluate(el=>el.scrollTop);
  // A manual scroll within the same section should remain until the next section transition.
  await page.locator('.content').evaluate(el=>{el.scrollTop=0;});
  await expect.poll(()=>page.locator('.content').evaluate(el=>el.scrollTop)).toBe(0);
  await page.waitForTimeout(700);
  expect(await page.locator('.content').evaluate(el=>el.scrollTop)).toBe(0);
  expect(before).toBeGreaterThan(0);
  await app.click('pbPlay');
});
