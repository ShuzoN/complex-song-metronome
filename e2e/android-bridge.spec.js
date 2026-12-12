/* Android アプリ（WebView）との連携。アプリが差し込む window.AndroidApp を模したものを置き、
   ページが送るメッセージと、アプリからのメッセージ（result / back / pause）への応じ方を確かめる。 */
const {test,expect}=require('./support/app');

test.beforeEach(async({page})=>{
  await page.addInitScript(()=>{
    const sent=[];
    const port={postMessage:data=>sent.push(JSON.parse(data)),onmessage:null};
    window.AndroidApp=port;
    window.__android={sent,deliver:msg=>port.onmessage && port.onmessage({data:JSON.stringify(msg)})};
  });
});

const sent=page=>page.evaluate(()=>window.__android.sent);
const deliver=(page,msg)=>page.evaluate(m=>window.__android.deliver(m),msg);

test('the page says ready, saves through the app and reports the chosen file name',async({app,page})=>{
  await expect.poll(()=>sent(page)).toContainEqual({type:'ready'});
  await page.click('#saveBtn');
  await expect.poll(async()=>(await sent(page)).find(m=>m.type==='saveFile')).toBeTruthy();
  const save=(await sent(page)).find(m=>m.type==='saveFile');
  expect(save.name).toMatch(/\.metronome\.yml$/);
  expect(save.text).toContain('kind: metronome.sequence');
  await deliver(page,{type:'result',id:save.id,ok:true,cancelled:false,name:'my-song.metronome.yml'});
  await expect(page.locator('#ioMsg')).toContainText('my-song.metronome.yml に保存しました');
});

test('a cancelled or failed save is reported without marking the song saved',async({app,page})=>{
  await page.click('#saveBtn');
  await expect.poll(async()=>(await sent(page)).filter(m=>m.type==='saveFile').length).toBe(1);
  const first=(await sent(page)).find(m=>m.type==='saveFile');
  await deliver(page,{type:'result',id:first.id,ok:false,cancelled:true});
  await expect(page.locator('#ioMsg')).toBeHidden();
  await page.click('#saveBtn');
  await expect.poll(async()=>(await sent(page)).filter(m=>m.type==='saveFile').length).toBe(2);
  const second=(await sent(page)).filter(m=>m.type==='saveFile')[1];
  await deliver(page,{type:'result',id:second.id,ok:false,cancelled:false});
  await expect(page.locator('#ioMsg')).toContainText('この環境ではファイルに書き出せません');
});

test('practice mode asks the app for fullscreen and back closes it before leaving',async({app,page})=>{
  await page.click('#fsBtn');
  await expect(page.locator('#fsOverlay')).toBeVisible();
  await expect.poll(()=>sent(page)).toContainEqual({type:'practice',open:true});
  await deliver(page,{type:'back',id:1});
  await expect(page.locator('#fsOverlay')).toBeHidden();
  await expect.poll(()=>sent(page)).toContainEqual({type:'practice',open:false});
  await expect.poll(()=>sent(page)).toContainEqual({type:'backDone',id:1,handled:true});
  await deliver(page,{type:'back',id:2});
  await expect.poll(()=>sent(page)).toContainEqual({type:'backDone',id:2,handled:false});
});

test('back closes an open dialog first',async({app,page})=>{
  await page.click('#speedOpen');
  await expect(page.locator('#speedDialog')).toBeVisible();
  await deliver(page,{type:'back',id:5});
  await expect(page.locator('#speedDialog')).toBeHidden();
  await expect.poll(()=>sent(page)).toContainEqual({type:'backDone',id:5,handled:true});
});

test('playback keeps the screen on and the app going to the background stops it',async({app,page})=>{
  await page.locator('#pbPlay').dispatchEvent('pointerdown');
  await expect(page.locator('#pbPlaySub')).toHaveText('停止');
  await expect.poll(()=>sent(page)).toContainEqual({type:'keepScreenOn',on:true});
  await deliver(page,{type:'pause'});
  await expect(page.locator('#pbPlaySub')).toHaveText('全体再生');
  await expect.poll(()=>sent(page)).toContainEqual({type:'keepScreenOn',on:false});
});

test('the main screen has no video or drum controls',async({app,page})=>{
  for(const id of ['ytUrl','recBtn','drEnter','drum','pbSeekL','pbSeekR','fsSeekL','fsSeekR','drumsOn'])
    await expect(page.locator('#'+id)).toHaveCount(0);
});
