const {test,expect}=require('./support/app');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'));

test('main and two PR previews retain independent auto-saved songs on the same origin',async({page,context})=>{
  const origin='http://app.test';
  await context.route('**/*',route=>{
    if(route.request().url().startsWith(origin+'/'))return route.fulfill({contentType:'text/html',body:html});
    return route.abort();
  });
  await page.goto(origin+'/complex-song-metronome/');
  await page.getByLabel('曲名',{exact:true}).fill('mainの曲');
  await page.getByLabel('曲名',{exact:true}).press('Tab');
  await expect.poll(()=>page.evaluate(()=>localStorage.getItem('csm:main:draft.active'))).toBe('mainの曲');
  const original=await page.evaluate(()=>localStorage.getItem('csm:main:draft:mainの曲'));
  const preview=await context.newPage();
  await preview.goto(origin+'/complex-song-metronome/pr-preview/pr-123/');
  await expect(preview.getByLabel('曲名',{exact:true})).not.toHaveValue('mainの曲');
  await preview.getByLabel('曲名',{exact:true}).fill('previewの曲');
  await preview.getByLabel('曲名',{exact:true}).press('Tab');
  await expect.poll(()=>preview.evaluate(()=>localStorage.getItem('csm:preview:pr-123:draft.active'))).toBe('previewの曲');
  expect(await preview.evaluate(()=>localStorage.getItem('csm:main:draft:mainの曲'))).toBe(original);
  const another=await context.newPage();
  await another.goto(origin+'/complex-song-metronome/pr-preview/pr-124/');
  await expect(another.getByLabel('曲名',{exact:true})).not.toHaveValue('previewの曲');
  await preview.reload();
  await expect(preview.getByLabel('曲名',{exact:true})).toHaveValue('previewの曲');
  // An older preview still writing the old keys cannot replace main's migrated data.
  await preview.evaluate(()=>{localStorage.setItem('csm:draft.active','old preview');localStorage.setItem('csm:draft:old preview','invalid');});
  await page.reload();
  await expect(page.getByLabel('曲名',{exact:true})).toHaveValue('mainの曲');
  expect(await page.evaluate(()=>localStorage.getItem('csm:main:draft:mainの曲'))).toBe(original);
});
