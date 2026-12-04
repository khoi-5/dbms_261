// T2 - Ảnh hưởng của index đến sắp xếp và lọc giá
// Chạy trong mongosh của MongoDB Compass. Mỗi cấu hình đo một lần.
(() => {
  const col = db.getSiblingDB("bkpee_index_db").products;
  // Đếm document trong collection products và phần tử trong mảng variants.
  print("Products: " + col.countDocuments({}));
  print("Variants: " + (col.aggregate([
    { $project: { n: { $size: "$variants" } } },
    { $group: { _id: null, total: { $sum: "$n" } } }
  ]).toArray()[0]?.total ?? 0));

  function drop(name) {
    if (col.getIndexes().some(i => i.name === name)) col.dropIndex(name);
  }
  function baseline() {
    printjson(col.getIndexes().map(i => ({ name: i.name, key: i.key })));
    if (col.getIndexes().some(i => i.name !== "_id_"))
      throw new Error("Còn index phụ; kiểm tra trước khi chạy demo.");
  }

  // Đo thời gian duyệt hết cursor; Explain chạy riêng, không tính vào thời gian đo.
  function run(label, pipeline) {
    print("\n" + label);
    const start = Date.now();
    let n = 0;
    const cursor = col.aggregate(pipeline);
    while (cursor.hasNext()) { cursor.next(); n++; }
    print("TimeMs=" + (Date.now() - start) + " | Returned=" + n);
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
        if (stage.nReturned !== undefined) print(name + " | Returned=" + stage.nReturned);
      }
    }
    print("CursorExplainMs=" + s.executionTimeMillis + " | DocsExamined=" + s.totalDocsExamined +
          " | KeysExamined=" + s.totalKeysExamined + " | Plan=" + [...new Set(stages)].join(" > "));
  }

  const index = "IX_EXP_T2_VariantPrice";
  drop(index);
  baseline();
  function _t2PricePipeline(q, price = 100000, low = 100000, high = 200000) {
    if (![price, low, high].every(Number.isFinite) || low > high)
      throw new Error("Giá hoặc khoảng giá không hợp lệ.");
    const condition = q === 5 ? price : { $gte: low, $lte: high };
    const firstMatch = q === 5 ? { "variants.price": price }
      : { variants: { $elemMatch: { price: condition } } };
    return [
      { $match: firstMatch },
      { $unwind: "$variants" },
      { $match: { "variants.price": condition } },
      { $project: { _id: 0, "variants.variant_id": 1, "variants.price": 1 } }
    ];
  }

  const price = 100000, low = 100000, high = 200000;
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

    // Q5: Lọc giá bằng giá trị xác định.
    run(label + " | Q5 - PRICE_EQ (" + price + ")", _t2PricePipeline(5, price, low, high));
    // Q6: Lọc theo khoảng giá, bao gồm hai đầu mút.
    run(label + " | Q6 - PRICE_RANGE (" + low + " - " + high + ")", _t2PricePipeline(6, price, low, high));

  }
  try {
    phase("BEFORE");
    // Tạo index trên products.variants.price.
    col.createIndex({ "variants.price": 1 }, { name: index });
    phase("AFTER");
  } finally { drop(index); }
  printjson(col.getIndexes().map(i => ({ name: i.name, key: i.key })));
  print("T2 COMPLETE");
})();
