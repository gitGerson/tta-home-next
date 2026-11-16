import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildFormAnswerRows, buildFormAnswerText, humanizeFieldKey } from "../src/modules/tickets/utils/form-answers";
import { createFormTemplateSchema } from "../src/modules/forms/schemas/form-template.schema";
import type { FormFieldDefinition } from "../src/modules/forms/types";

const fields: FormFieldDefinition[] = [
  { id: "f1", name: "customer_name", label: "Jenis Outlet", type: "SELECT", required: true, options: ["A"] },
  { id: "f2", name: "n", label: "Nama Pelanggan", type: "TEXT", required: true },
  { id: "f3", name: "h", label: "Hari, tanggal transaksi", type: "DATE", required: true },
];

describe("buildFormAnswerRows", () => {
  it("labels answers with template field labels in template order", () => {
    const rows = buildFormAnswerRows({ h: "2026-11-16", n: "bghh", customer_name: "A" }, fields);
    assert.deepEqual(
      rows.map((r) => [r.key, r.label, r.value]),
      [
        ["customer_name", "Jenis Outlet", "A"],
        ["n", "Nama Pelanggan", "bghh"],
        ["h", "Hari, tanggal transaksi", "2026-11-16"],
      ]
    );
  });

  it("skips template fields without an answer and appends unknown keys with a humanized label", () => {
    const rows = buildFormAnswerRows({ n: "x", old_field_key: "y" }, fields);
    assert.deepEqual(
      rows.map((r) => [r.key, r.label]),
      [
        ["n", "Nama Pelanggan"],
        ["old_field_key", "Old Field Key"],
      ]
    );
  });

  it("falls back to humanized keys when the template is gone", () => {
    const rows = buildFormAnswerRows({ issue_details: "z" }, null);
    assert.deepEqual(rows, [{ key: "issue_details", label: "Issue Details", value: "z" }]);
  });

  it("builds copyable 'Label: value' text, one answer per line", () => {
    const text = buildFormAnswerText(
      { n: "Raden\nFathur", customer_name: "A", h: "", extra: ["x", "y"] },
      fields
    );
    assert.equal(
      text,
      ["Jenis Outlet: A", "Nama Pelanggan: Raden Fathur", "Hari, tanggal transaksi: -", "Extra: x, y"].join("\n")
    );
  });

  it("puts the form name above the answers when given", () => {
    const text = buildFormAnswerText({ n: "bghh" }, fields, "Form Keluhan Produk");
    assert.equal(text, "Form Keluhan Produk\nNama Pelanggan: bghh");
  });

  it("humanizes keys", () => {
    assert.equal(humanizeFieldKey("8_tanggapan_crew"), "8 Tanggapan Crew");
  });
});

describe("createFormTemplateSchema", () => {
  const base = { code: "fkpc", title: "Form Keluhan", category: "KULINER" as const, isActive: true };

  it("rejects duplicate field keys", () => {
    const result = createFormTemplateSchema.safeParse({
      ...base,
      fields: [
        { id: "a", name: "n", label: "Nama", type: "TEXT", required: true },
        { id: "b", name: "n", label: "No. Whatsapp", type: "TEXT", required: true },
      ],
    });
    assert.equal(result.success, false);
    assert.match(result.error!.issues[0].message, /Duplicate field key "n"/);
  });

  it("accepts unique field keys", () => {
    const result = createFormTemplateSchema.safeParse({
      ...base,
      fields: [
        { id: "a", name: "nama", label: "Nama", type: "TEXT", required: true },
        { id: "b", name: "no_whatsapp", label: "No. Whatsapp", type: "TEXT", required: true },
      ],
    });
    assert.equal(result.success, true);
  });
});
