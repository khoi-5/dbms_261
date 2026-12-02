// T2 - Ảnh hưởng của index đến sắp xếp
// Chạy trong mongosh của MongoDB Compass. 1 warmup + 3 lần đo, lấy median.
(() => {
  if (db.getName() !== "bkpee_index_db") throw new Error("Chọn database bkpee_index_db trước khi chạy.");
  const col = db.products;
  // Đếm document trong collection products và phần tử trong mảng variants.
  const productCount = col.countDocuments({});
  const variantCount = col.aggregate([
    { $project: { n: { $size: "$variants" } } },
    { $group: { _id: null, total: { $sum: "$n" } } }
  ]).toArray()[0]?.total ?? 0;
  print("Products: " + productCount + " | Variants: " + variantCount);
  if (!((productCount === 3000 && variantCount === 10000) ||
        (productCount === 16500 && variantCount === 50000)))
    throw new Error("Dataset không đúng 10K/50K.");
  const median = a => a.slice().sort((x,y) => x-y)[1];

  function drop(name) {
    if (col.getIndexes().some(i => i.name === name)) col.dropIndex(name);
  }
  function baseline() {
    printjson(col.getIndexes().map(i => ({ name: i.name, key: i.key })));
    if (col.getIndexes().some(i => i.name !== "_id_"))
      throw new Error("Còn index phụ; kiểm tra trước khi chạy benchmark.");
  }

  // Đo thời gian duyệt hết cursor; Explain chạy riêng, không tính vào thời gian đo.
  function run(label, pipeline) {
    const times = [];
    const expected = label.includes("SORT_ALL") ? variantCount : 100;
    for (let i = 0; i <= 3; i++) {
      const start = Date.now();
      let n = 0;
      const cursor = col.aggregate(pipeline);
      while (cursor.hasNext()) { cursor.next(); n++; }
      const elapsed = Date.now() - start;
      if (n !== expected) throw new Error("Sai số kết quả: " + label);
      print(label + " | " + (i === 0 ? "WARMUP" : "RUN " + i) + " | TimeMs=" + elapsed + " | Returned=" + n);
      if (i > 0) times.push(elapsed);
    }
    print(label + " | MEDIAN(ms)=" + median(times));
    pending.push({ label, pipeline });
  }
  const pending = [];
  function showExplain(label, pipeline) {
    // Gửi lệnh Explain trực tiếp đến MongoDB Server.
    const database = db.getSiblingDB("bkpee_index_db");
    const e = database.runCommand({
      explain: { aggregate: "products", pipeline: pipeline, cursor: {} },
      verbosity: "executionStats"
    });
    if (e.ok !== 1) throw new Error("Explain failed: " + e.errmsg);
    let c = e;
    for (const stage of (e.stages || [])) {
      if (stage.$cursor) { c = stage.$cursor; break; }
    }
    const s = c.executionStats || {};
    if (s.totalDocsExamined === undefined || s.totalKeysExamined === undefined) {
      printjson(e);
      throw new Error("Không đọc được executionStats.");
    }
    const stages = [];
    function walk(node) {
      if (!node || typeof node !== "object") return;
      if (typeof node.stage === "string") stages.push(node.stage);
      for (const value of Object.values(node)) if (typeof value === "object") walk(value);
    }
    walk(c.queryPlanner?.winningPlan);
    for (const stage of e.stages || []) {
      const name = Object.keys(stage).find(k => k.startsWith("$"));
      if (name && name !== "$cursor") {
        stages.push(name);
        if (stage.nReturned !== undefined) print(label + " | " + name + " | Returned=" + stage.nReturned);
      }
    }
    print(label + " | CursorExplainMs=" + s.executionTimeMillis + " | DocsExamined=" + s.totalDocsExamined +
          " | KeysExamined=" + s.totalKeysExamined + " | CursorReturned=" + s.nReturned + " | Plan=" + [...new Set(stages)].join(" > "));
  }

  const index = "IX_EXP_T2_VariantPrice";
  drop(index);
  baseline();
  function phase(label) {
    // Q1: Tách mảng variants của products, lấy toàn bộ kết quả, sắp xếp theo variants.price tăng dần, sau đó theo variants.variant_id cùng chiều.
    const q1 = [{ $unwind: "$variants" }, { $sort: { "variants.price": 1, "variants.variant_id": 1 } }, { $project: { _id: 0, "variants.variant_id": 1, "variants.price": 1 } }];
    run(label + " | Q1 - SORT_ALL", q1);

    // Q2: Tách mảng variants của products, lấy 100 kết quả, sắp xếp theo variants.price tăng dần, sau đó theo variants.variant_id cùng chiều.
    const q2 = [{ $unwind: "$variants" }, { $sort: { "variants.price": 1, "variants.variant_id": 1 } }, { $limit: 100 }, { $project: { _id: 0, "variants.variant_id": 1, "variants.price": 1 } }];
    run(label + " | Q2 - TOP100_ASC", q2);

    // Q3: Tách mảng variants của products, lấy 100 kết quả, sắp xếp theo variants.price giảm dần, sau đó theo variants.variant_id cùng chiều.
    const q3 = [{ $unwind: "$variants" }, { $sort: { "variants.price": -1, "variants.variant_id": -1 } }, { $limit: 100 }, { $project: { _id: 0, "variants.variant_id": 1, "variants.price": 1 } }];
    run(label + " | Q3 - TOP100_DESC", q3);

    // Q4: Tách mảng variants của products, lấy 100 kết quả, sắp xếp theo variants.price tăng dần.
    const q4 = [{ $unwind: "$variants" }, { $sort: { "variants.price": 1 } }, { $limit: 100 }, { $project: { _id: 0, "variants.variant_id": 1, "variants.price": 1 } }];
    run(label + " | Q4 - TOP100_PRICE_ASC", q4);

  }
  try {
    phase("BEFORE");
    for (const p of pending.splice(0)) showExplain(p.label, p.pipeline);
    // Tạo index trên products.variants.price.
    col.createIndex({ "variants.price": 1 }, { name: index });
    phase("AFTER");
    for (const p of pending.splice(0)) showExplain(p.label, p.pipeline);
  } finally { drop(index); }
  printjson(col.getIndexes().map(i => ({ name: i.name, key: i.key })));
  print("T2 COMPLETE");
})();
