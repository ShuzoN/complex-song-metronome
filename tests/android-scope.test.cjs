/* Android 版（android-main ブランチ）の範囲を守るテスト。
   ストアの審査とアプリの説明（データの収集なし・外部への通信なし）に関わるので、
   YouTube の埋め込み・ドラム入力・外部への読み込みが紛れ込んだら気づけるようにする。 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');

test('the page loads nothing from other hosts', () => {
  const urls = html.match(/\bhttps?:\/\/[^\s"'<>)]+/g) || [];
  assert.deepEqual(urls, [], 'index.html に外部の URL がある');
  for (const m of html.matchAll(/<(?:script|link|img|iframe)\b[^>]*\b(?:src|href)="([^"]+)"/g)) {
    assert.ok(!/^(?:[a-z]+:)?\/\//i.test(m[1]), `外部から読み込んでいる: ${m[1]}`);
  }
  const css = fs.readFileSync(path.join(__dirname, '../fonts/fonts.css'), 'utf8');
  assert.ok(!/\/\//.test(css.replace(/\/\*[\s\S]*?\*\//g, '')), 'fonts.css が外部を参照している');
});

test('no YouTube player or drum input remains', () => {
  for (const banned of [/youtube/i, /iframe_api/i, /\bYT\.Player\b/, /webaudiofont/i, /VideoGateway|VideoSync|VideoPadService|VideoView/,
                        /DrumView|DrumPlayback|DrumEditSession|DrumService\b/, /id="(?:drEnter|drum|ytUrl|recBtn|pbSeekL|pbSeekR|fsSeekL|fsSeekR)"/]) {
    assert.ok(!banned.test(html), `${banned} が残っている`);
  }
});

test('every bundled font file referenced by fonts.css exists and has a license', () => {
  const css = fs.readFileSync(path.join(__dirname, '../fonts/fonts.css'), 'utf8');
  const files = [...css.matchAll(/url\(([^)]+)\)/g)].map(m => m[1]);
  assert.ok(files.length >= 9);
  for (const f of files) assert.ok(fs.existsSync(path.join(__dirname, '../fonts', f)), `${f} がない`);
  for (const lic of ['ZenKakuGothicNew-OFL.txt', 'BigShouldersDisplay-OFL.txt', 'DMMono-OFL.txt', 'MaterialSymbols-Apache-2.0.txt']) {
    assert.ok(fs.existsSync(path.join(__dirname, '../fonts/licenses', lic)), `${lic} がない`);
  }
});
