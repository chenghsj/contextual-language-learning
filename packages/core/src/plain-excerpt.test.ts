import assert from "node:assert/strict";
import test from "node:test";
import { plainExcerpt } from "./plain-excerpt";

test("Markdown syntax is removed while the readable text stays", () => {
  assert.equal(
    plainExcerpt(
      "# 日常會話的留白\n\n**まだ決めていない。** 還沒有決定。\n\n## 換一種說法\n\n- 考え中です。\n- *あとで*決めよう。\n\n> 引用 `code` 與[連結](https://example.test)\n\n![remote](https://remote.invalid/image.png)",
    ),
    "日常會話的留白 まだ決めていない。 還沒有決定。 換一種說法 考え中です。 あとで決めよう。 引用 code 與連結",
  );
});

test("tables, fences, rules, HTML and nested markers read as plain text", () => {
  assert.equal(
    plainExcerpt(
      "| 詞 | 意思 |\n| --- | :-: |\n| 留白 | blank |\n\n---\n\n```ts\nlet a = 1;\n```\n> ## 標題\n<b>粗體</b>",
    ),
    "詞 意思 留白 blank let a = 1; 標題 粗體",
  );
});

test("an excerpt cut inside a link or image leaves no fragment", () => {
  assert.equal(plainExcerpt("結尾 ![圖片](https://remote.inv"), "結尾");
  assert.equal(plainExcerpt("結尾 ![圖"), "結尾");
  assert.equal(plainExcerpt("結尾 [說明](https://exam"), "結尾 說明");
});

test("ordinary punctuation is preserved", () => {
  for (const text of [
    "1. 先聽 2 * 3 = 6，再比較 a < b",
    "填空：I ____ to school. snake_case_name",
    "C# 與 #標籤",
  ])
    assert.equal(plainExcerpt(text), text);
});
