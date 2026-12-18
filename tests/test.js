import assert from "node:assert/strict";
import { normalizeBook, normalizeSubjectWork, addToShelf, removeFromShelf, toggleRead, isOnShelf, titleHue, pickCoverColor, flowPose, dedupeRows } from "../books.js";

let passed = 0;
function test(name, fn) { fn(); passed += 1; console.log("ok -", name); }

test("normalizeBook fills in defaults for missing fields", () => {
  const out = normalizeBook({ key: "/works/1", title: "Some Book" });
  assert.equal(out.author, "Unknown author");
  assert.equal(out.year, null);
  assert.equal(out.coverId, null);
  assert.equal(out.editionKey, null);
});

test("normalizeBook keeps real fields when present", () => {
  const out = normalizeBook({
    key: "/works/1", title: "Dune", author_name: ["Frank Herbert"],
    first_publish_year: 1965, cover_i: 12345, cover_edition_key: "OL1M",
  });
  assert.equal(out.author, "Frank Herbert");
  assert.equal(out.year, 1965);
  assert.equal(out.coverId, 12345);
  assert.equal(out.editionKey, "OL1M");
});

test("normalizeSubjectWork fills in defaults for missing fields", () => {
  const out = normalizeSubjectWork({ key: "/works/1", title: "Some Book" });
  assert.equal(out.author, "Unknown author");
  assert.equal(out.year, null);
  assert.equal(out.coverId, null);
  assert.equal(out.editionKey, null);
});

test("normalizeSubjectWork keeps real fields when present", () => {
  const out = normalizeSubjectWork({
    key: "/works/1", title: "Dune", authors: [{ name: "Frank Herbert", key: "/authors/1" }],
    first_publish_year: 1965, cover_id: 12345, cover_edition_key: "OL1M",
  });
  assert.equal(out.author, "Frank Herbert");
  assert.equal(out.year, 1965);
  assert.equal(out.coverId, 12345);
  assert.equal(out.editionKey, "OL1M");
});

test("addToShelf adds a new book with status 'want'", () => {
  const out = addToShelf([], { key: "/works/1", title: "Dune" }, 1000);
  assert.equal(out.length, 1);
  assert.equal(out[0].status, "want");
});

test("addToShelf does not add a duplicate key", () => {
  const start = [{ key: "/works/1", title: "Dune", status: "want", savedAt: 1 }];
  const out = addToShelf(start, { key: "/works/1", title: "Dune" }, 2000);
  assert.equal(out.length, 1);
});

test("removeFromShelf drops the matching key", () => {
  const start = [{ key: "/works/1" }, { key: "/works/2" }];
  const out = removeFromShelf(start, "/works/1");
  assert.deepEqual(out.map((b) => b.key), ["/works/2"]);
});

test("toggleRead flips status for the matching key only", () => {
  const start = [
    { key: "/works/1", status: "want" },
    { key: "/works/2", status: "want" },
  ];
  const out = toggleRead(start, "/works/1");
  assert.equal(out[0].status, "read");
  assert.equal(out[1].status, "want");
});

test("isOnShelf reports whether a key is present", () => {
  const shelf = [{ key: "/works/1" }];
  assert.equal(isOnShelf(shelf, "/works/1"), true);
  assert.equal(isOnShelf(shelf, "/works/999"), false);
});

test("titleHue is stable and in range", () => {
  assert.equal(titleHue("Dune"), titleHue("Dune"));
  assert.notEqual(titleHue("Dune"), titleHue("Emma"));
  for (const t of ["", "Dune", "A very long title indeed"]) {
    const h = titleHue(t);
    assert.ok(h >= 0 && h < 360);
  }
});

test("pickCoverColor favors vivid pixels over pale background", () => {
  const px = [];
  for (let i = 0; i < 90; i++) px.push(250, 248, 245, 255); // paper white
  for (let i = 0; i < 10; i++) px.push(200, 30, 30, 255);   // red title
  const c = pickCoverColor(px);
  assert.ok(c.r > c.g + 60 && c.r > c.b + 60);
});

test("pickCoverColor falls back to the average for grey covers", () => {
  const px = [];
  for (let i = 0; i < 50; i++) px.push(100, 100, 100, 255);
  assert.deepEqual(pickCoverColor(px), { r: 100, g: 100, b: 100 });
  assert.equal(pickCoverColor([0, 0, 0, 0]), null);
});

test("flowPose is flat in the middle and turned at the edges", () => {
  assert.deepEqual(flowPose(0.5), { tilt: 0, scale: 1, opacity: 1 });
  assert.equal(flowPose(0).tilt, -28);
  assert.equal(flowPose(1).tilt, 28);
  assert.equal(flowPose(-3).tilt, -28);
  assert.ok(Math.abs(flowPose(0.2).tilt) < 28 && flowPose(0.2).tilt < 0);
});

test("dedupeRows keeps a book only in its first row and caps row length", () => {
  const b = (k) => ({ key: k });
  const rows = dedupeRows([[b("a"), b("b"), b("c")], [b("b"), b("d"), b("e"), b("f")]], 2, [b("a")]);
  assert.deepEqual(rows.map((r) => r.map((x) => x.key)), [["b", "c"], ["d", "e"]]);
});

console.log(`\n${passed} passed`);