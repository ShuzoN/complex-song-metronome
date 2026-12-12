/* Web 版で保存した曲（動画の URL・動画位置・ドラムの打点つき）を Android 版で読み込んで保存し直しても、
   使わない項目が消えずにそのまま残ること。 */
const {test,expect}=require('./support/app');

const WEB_SONG=`version: 1
kind: metronome.sequence
name: 動画つきの曲
tempo: 140
video: "https://www.youtube.com/watch?v=abcdefghijk&t=12"
groups:
  - name: イントロ
    repeat: 2
    cue: 12.34
    repCues: [12.34, 15.78]
    pattern: [7/8]
    drums:
      - span: 1
        hits:
          kick: [0, 3]
          snare: [5]
    swing:
      unit: 8
      amount: 60
`;

test('video, cues, drums and swing written by the web version survive a load and save',async({app})=>{
  await app.loadYaml(WEB_SONG);
  const doc=await app.exportDoc();
  expect(doc.video).toBe('https://www.youtube.com/watch?v=abcdefghijk&t=12');
  const g=doc.groups[0];
  expect(g.cue).toBe(12.34);
  expect(g.repCues).toEqual([12.34,15.78]);
  expect(g.drums).toEqual([{span:1,hits:{snare:[5],kick:[0,3]}}]);
  expect(g.swing).toEqual({unit:8,amount:60});
});

test('playing a song with drums sounds only the clicks',async({app})=>{
  await app.loadYaml(WEB_SONG);
  await app.page.locator('#pbPlay').dispatchEvent('pointerdown');
  await app.waitPlayed(1);
  await app.page.locator('#pbPlay').dispatchEvent('pointerdown');
  const kinds=new Set((await app.audio()).map(e=>e.kind));
  expect([...kinds]).toEqual(['click']);
});
