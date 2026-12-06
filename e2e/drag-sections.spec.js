const {test,expect}=require('./support/app');
const yaml=`name: 区間移動\ntempo: 120\nsections:\n  - id: a\n    name: Aメロ\n  - id: b\n    name: Bメロ\ngroups:\n  - sectionId: a\n    repeat: 2\n    pattern: [3/4]\n  - sectionId: a\n    repeat: 3\n    pattern: [5/8]\n  - sectionId: b\n    repeat: 4\n    pattern: [7/8]\n`;
const order=page=>expect.poll(()=>page.getByLabel('区間名',{exact:true}).evaluateAll(ns=>ns.map(n=>n.value)));
async function drag(page,cancel=false){
  const handle=page.locator('.section-handle').first();
  const from=await handle.boundingBox(),to=await page.locator('.section-region').last().boundingBox();
  await page.mouse.move(from.x+from.width/2,from.y+from.height/2);await page.mouse.down();
  await page.mouse.move(to.x+to.width/2,to.y+to.height-3,{steps:8});
  await expect(page.locator('.section-drop-after')).toHaveCount(1);
  if(cancel)await page.keyboard.press('Escape');
  await page.mouse.up();
}
test('dragging a section moves all rhythm groups and supports undo, redo and saved order',async({app,page})=>{
  await page.setViewportSize({width:1280,height:1400});await app.loadYaml(yaml);
  await drag(page);
  await order(page).toEqual(['Bメロ','Aメロ']);
  let doc=await app.exportDoc();
  expect(doc.groups.map(g=>g.pattern[0])).toEqual(['7/8','3/4','5/8']);
  await app.click('undoBtn');await order(page).toEqual(['Aメロ','Bメロ']);
  await app.click('redoBtn');await order(page).toEqual(['Bメロ','Aメロ']);
  await app.loadYaml(await app.exportText());await order(page).toEqual(['Bメロ','Aメロ']);
  await app.click('pbPlay');await expect(page.locator('.section-handle').first()).toBeDisabled();
  await app.click('pbPlay');
});
test('cancel leaves order unchanged and arrow keys move the focused section',async({app,page})=>{
  await page.setViewportSize({width:1280,height:1400});await app.loadYaml(yaml);
  await drag(page,true);await order(page).toEqual(['Aメロ','Bメロ']);
  await page.locator('.section-handle').first().press('ArrowDown');
  await order(page).toEqual(['Bメロ','Aメロ']);
  await expect(page.locator('.section-handle').last()).toBeFocused();
});
test('touch dragging moves a whole section',async({app,page,context})=>{
  await page.setViewportSize({width:390,height:1400});await app.loadYaml(yaml);
  const from=await page.locator('.section-handle').first().boundingBox();
  const to=await page.locator('.section-region').last().boundingBox();
  const session=await context.newCDPSession(page);
  const touch=(type,x,y)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});
  await touch('touchStart',from.x+from.width/2,from.y+from.height/2);
  await touch('touchMove',to.x+to.width/2,to.y+to.height-3);
  await expect(page.locator('.section-drop-after')).toHaveCount(1);
  await touch('touchEnd');
  await order(page).toEqual(['Bメロ','Aメロ']);
});

test('dragging near the content edge scrolls to offscreen sections and cancels cleanly',async({app,page})=>{
  await page.setViewportSize({width:390,height:844});
  const sections=Array.from({length:8},(_,i)=>`  - id: s${i}\n    name: 区間${i}`);
  const groups=Array.from({length:8},(_,i)=>`  - sectionId: s${i}\n    pattern: [4/4]`);
  await app.loadYaml(`name: 長い曲\nsections:\n${sections.join('\n')}\ngroups:\n${groups.join('\n')}\n`);
  const handle=page.locator('.section-handle').first();await handle.scrollIntoViewIfNeeded();
  const from=await handle.boundingBox(),content=page.locator('.content');
  const bounds=await content.boundingBox(),before=await content.evaluate(n=>n.scrollTop);
  await page.mouse.move(from.x+from.width/2,from.y+from.height/2);await page.mouse.down();
  await page.mouse.move(bounds.x+bounds.width/2,bounds.y+bounds.height-8,{steps:8});
  await expect.poll(()=>content.evaluate(n=>n.scrollTop)).toBeGreaterThan(before+100);
  await page.keyboard.press('Escape');await page.mouse.up();
  await expect(page.locator('.section-dragging,.section-drop-before,.section-drop-after')).toHaveCount(0);
  await order(page).toEqual(Array.from({length:8},(_,i)=>`区間${i}`));
});

async function moveHandle(page,handle,target,fraction=.9){
  await handle.scrollIntoViewIfNeeded();
  const from=await handle.boundingBox(),to=await target.boundingBox();
  await page.mouse.move(from.x+from.width/2,from.y+from.height/2);await page.mouse.down();
  await page.mouse.move(to.x+to.width/2,to.y+to.height*fraction,{steps:3});
  // RAFを待たずに離しても最後の位置を使う。
  await page.mouse.up();
}
test('downward section drag uses the header even when the destination body is tall',async({app,page})=>{
  await page.setViewportSize({width:1280,height:1600});await app.loadYaml(yaml);
  await page.locator('.section-region').last().locator('.group').click();
  await moveHandle(page,page.locator('.section-handle').first(),page.locator('.section-header').last());
  await order(page).toEqual(['Bメロ','Aメロ']);
});
test('groups move down, cross section boundaries, and enter an empty section',async({app,page})=>{
  await page.setViewportSize({width:1280,height:1600});await app.loadYaml(yaml);
  const regions=page.locator('.section-region');
  const groupHandle=region=>region.locator('.group .handle').first();
  await moveHandle(page,groupHandle(regions.first()),regions.first().locator('.g-head').last());
  let doc=await app.exportDoc();expect(doc.groups.map(g=>g.pattern[0])).toEqual(['5/8','3/4','7/8']);
  await moveHandle(page,groupHandle(regions.first()),regions.last().locator('.section-header'),.2);
  doc=await app.exportDoc();expect(doc.groups.map(g=>g.pattern[0])).toEqual(['3/4','5/8','7/8']);
  expect(doc.groups.map(g=>g.sectionId)).toEqual(['section-1','section-2','section-2']);
  await moveHandle(page,groupHandle(regions.first()),regions.last().locator('.g-head').last());
  await expect(regions.first().locator('.group')).toHaveCount(0);
  await moveHandle(page,groupHandle(regions.last()),regions.first().locator('.section-header'));
  doc=await app.exportDoc();expect(doc.groups.map(g=>g.pattern[0])).toEqual(['5/8','7/8','3/4']);
  expect(doc.groups.map(g=>g.sectionId)).toEqual(['section-1','section-2','section-2']);
  await app.click('undoBtn');await expect(regions.first().locator('.group')).toHaveCount(0);
  await app.click('redoBtn');await expect(regions.first().locator('.group')).toHaveCount(1);
});
