/* フィクスチャ（e2e/fixtures/*.yml）ごとに、同じ観点を毎回確かめる。
   - 読み込んで書き出した YAML（Android 版はドラムを編集・再生しないが、打点・動画の項目は消さずに書き戻す）
   - 通し再生で鳴る音（最初の数秒。クリックだけで、ドラムは鳴らない）
   期待値は e2e/golden/ にある。 */
const { test, expect, fixtureNames, golden, audioDigest } = require("./support/app");

const PLAY_WINDOW = 5;   // 通し再生で比べる秒数

for(const name of fixtureNames()){
  test.describe(name, () => {
    test("読み込んで書き出した YAML", async ({app}) => {
      await app.loadFixture(name);
      golden(name + ".export.yml", await app.exportText());
    });

    test("通し再生で鳴る音", async ({app}) => {
      await app.loadFixture(name);
      await app.page.locator("#pbPlay").dispatchEvent("pointerdown");
      await app.waitPlayed(PLAY_WINDOW + 0.3);
      await app.page.locator("#pbPlay").dispatchEvent("pointerdown");
      const digest = audioDigest(await app.audio(), PLAY_WINDOW);
      expect(digest.every(line => / click:/.test(line)), "ドラムの音が鳴っていない").toBe(true);
      golden(name + ".audio.json", digest);
    });
  });
}
