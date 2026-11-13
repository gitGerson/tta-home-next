import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  isHtmlContent,
  plainTextToHtml,
  stripHtmlToText,
} from "../src/modules/chatbot/utils/rich-text";

describe("chatbot rich-text utilities", () => {
  it("detects HTML vs plain text", () => {
    assert.equal(isHtmlContent(""), false);
    assert.equal(isHtmlContent(null), false);
    assert.equal(isHtmlContent("Halo {{customer_name}}"), false);
    assert.equal(isHtmlContent("5 < 10 and 10 > 5"), false);
    assert.equal(isHtmlContent("<p>Halo</p>"), true);
    assert.equal(
      isHtmlContent('<p>Kunjungi <a href="https://tongtji.com">website</a></p>'),
      true
    );
  });

  it("converts legacy plain text newlines to TipTap paragraphs", () => {
    assert.equal(plainTextToHtml(""), "");
    assert.equal(
      plainTextToHtml("Halo\nSilahkan pilih:"),
      "<p>Halo</p><p>Silahkan pilih:</p>"
    );
    assert.equal(
      plainTextToHtml("5 < 10 & 10 > 5"),
      "<p>5 &lt; 10 &amp; 10 &gt; 5</p>"
    );
    const existingHtml = '<p><strong>Halo</strong></p>';
    assert.equal(plainTextToHtml(existingHtml), existingHtml);
  });

  it("strips HTML cleanly for node previews and snippets", () => {
    assert.equal(stripHtmlToText(""), "");
    assert.equal(stripHtmlToText("  Plain text  "), "Plain text");
    assert.equal(
      stripHtmlToText(
        '<p>Halo <strong>{{customer_name}}</strong>!</p><p>Klik <a href="https://tongtji.com">di sini</a> &amp; cek info.</p>'
      ),
      "Halo {{customer_name}}! Klik di sini & cek info."
    );
  });
});
