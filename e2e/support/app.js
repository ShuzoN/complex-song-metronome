/* テストからアプリを操作するための薄い道具箱。
   触るのは画面（DOM の id・ボタン）と、ブラウザの境目（ファイルの読み込み・ダウンロード・Web Audio）だけ。
   アプリ内部の関数や状態には触らない＝内部を作り替えても、ふるまいが同じならテストは通る。 */
const fs = require("node:fs");
const path = require("node:path");
const YAML = require("yaml");
const base = require("@playwright/test");

const ROOT = path.join(__dirname, "..", "..");
const INDEX = fs.readFileSync(path.join(ROOT, "index.html"));
const SPY = path.join(__dirname, "audio-spy.js");
const FIXTURES = path.join(__dirname, "..", "fixtures");
const GOLDEN = path.join(__dirname, "..", "golden");
const ORIGIN = "http://app.test/";

const fixture = name => fs.readFileSync(path.join(FIXTURES, name + ".yml"), "utf8");
const fixtureNames = () => fs.readdirSync(FIXTURES).filter(f => f.endsWith(".yml")).map(f => f.replace(/\.yml$/, "")).sort();

class App {
  constructor(page){ this.page = page; }

  async goto(){
    const page = this.page;
    // 外部への通信は遮断し、アプリは index.html だけを配る
    await page.context().route("**/*", route => {
      const url = route.request().url();
      if(url === ORIGIN || url === ORIGIN + "index.html") return route.fulfill({status: 200, contentType: "text/html; charset=utf-8", body: INDEX});
      return route.abort();
    });
    await page.addInitScript({path: SPY});
    await page.addInitScript(() => {
      // 保存・読み込みのダイアログ API を消して、ダウンロードと <input type=file> の経路に固定する
      delete window.showSaveFilePicker; delete window.showOpenFilePicker;
      try{
        if(!sessionStorage.getItem("__e2e_init")){
          sessionStorage.setItem("__e2e_init", "1");
          localStorage.clear();
        }
      }catch(_){}
    });
    await page.goto(ORIGIN);
    await base.expect(page.locator("#groups")).toBeVisible();
  }

  // ---- ファイル ----
  async loadYaml(text, name = "fixture.metronome.yml"){
    await this.page.setInputFiles("#ioFile", {name, mimeType: "text/yaml", buffer: Buffer.from(text)});
    await base.expect(this.page.locator("#ioMsg")).toContainText("読み込みました");
  }
  async loadFixture(name){ await this.loadYaml(fixture(name), name + ".metronome.yml"); }
  async exportText(){
    const [dl] = await Promise.all([this.page.waitForEvent("download"), this.page.click("#saveBtn")]);
    const chunks = [];
    for await (const c of await dl.createReadStream()) chunks.push(c);
    return Buffer.concat(chunks).toString("utf8");
  }
  async exportDoc(){ return YAML.parse(await this.exportText()); }

  // ---- 画面 ----
  async click(id){ await this.page.click("#" + id); }

  // ---- 音 ----
  async audio(){ return this.page.evaluate(() => window.__audioSpy.events()); }
  async audioNow(){ return this.page.evaluate(() => window.__audioSpy.now()); }
  async resetAudio(){ await this.page.evaluate(() => window.__audioSpy.reset()); }
  // 最初の音が鳴ってから sec 秒ぶん鳴り終わるまで待つ（開始までの空白・準備の長さに左右されない）
  async waitPlayed(sec){
    await this.page.waitForFunction(x => {
      const ev = window.__audioSpy.events().filter(e => !e.cancelled);
      return ev.length > 0 && window.__audioSpy.now() >= ev[0].time + x;
    }, sec, {timeout: (sec + 15) * 1000, polling: 50});
  }
  async waitAudio(sec){ const t = await this.audioNow(); await this.page.waitForFunction(x => window.__audioSpy.now() >= x, t + sec, {timeout: (sec + 10) * 1000}); }
}


const test = base.test.extend({
  app: async ({page}, use) => { const app = new App(page); await app.goto(); await use(app); }
});

module.exports = { test, expect: base.expect, App, fixture, fixtureNames, GOLDEN, YAML };

// ---- ゴールデン（フィクスチャごとの期待値ファイル）----
// UPDATE_GOLDEN=1 のときは書き出す。リファクタリングの PR ではゴールデンを書き換えない（変わったらふるまいが変わった合図）
function golden(file, actual){
  const p = path.join(GOLDEN, file);
  const text = typeof actual === "string" ? actual : JSON.stringify(actual, null, 1) + "\n";
  if(process.env.UPDATE_GOLDEN){ fs.mkdirSync(GOLDEN, {recursive: true}); fs.writeFileSync(p, text); return; }
  if(!fs.existsSync(p)) throw new Error("ゴールデンがありません: " + file + "（pnpm test:e2e:update で作成）");
  base.expect(text, file).toBe(fs.readFileSync(p, "utf8"));
}


// 鳴った音の要約：最初の音からの相対時刻（ms）で、取り消されなかったものだけ
function audioDigest(events, windowSec){
  const live = events.filter(e => !e.cancelled);
  if(!live.length) return [];
  const t0 = live[0].time;
  return live.filter(e => e.time - t0 <= windowSec + 1e-9)
    .map(e => Math.round((e.time - t0) * 1000) + " " + (e.kind === "click" ? "click:" + e.level : e.inst))
    .sort((a, b) => parseInt(a) - parseInt(b) || a.localeCompare(b));
}

module.exports.golden = golden;
module.exports.audioDigest = audioDigest;
