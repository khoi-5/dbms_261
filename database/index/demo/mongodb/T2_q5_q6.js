// Chạy riêng Q5/Q6 theo đúng quy trình hàm demo đã dùng.
(() => {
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

function _demoSingle(group, q, mode, price = 100000, low = 100000, high = 200000) {
  const database = db.getSiblingDB("bkpee_index_db");
  const col = database.products;
  const productCount = col.countDocuments({});
  const variantCount = col.aggregate([
    { $project: { n: { $size: "$variants" } } },
    { $group: { _id: null, total: { $sum: "$n" } } }
  ]).toArray()[0]?.total ?? 0;
  if (!((productCount === 3000 && variantCount === 10000) ||
        (productCount === 16500 && variantCount === 50000)))
    throw new Error("Dataset không đúng 10K hoặc 50K.");
  const configs = {
    T2: { index: ["IX_EXP_T2_VariantPrice", { "variants.price": 1 }] },
    T2_product: { index: ["IX_EXP_T2_MinPrice", { min_price: 1 }] },
    T2_product_componded_index: { index: ["IX_EXP_T2_MinPriceId", { min_price: 1, _id: 1 }] },
    T3: {
      sellername: ["IX_EXP_T3_SellerName", { seller_id: 1, product_name: 1 }],
      nameseller: ["IX_EXP_T3_NameSeller", { product_name: 1, seller_id: 1 }]
    }
  };
  if (!configs[group] || !Number.isInteger(q) || q < 1 || q > (group === "T3" ? 2 : group === "T2" ? 6 : 4) ||
      (mode !== "base" && !configs[group][mode])) throw new Error("Cấu hình không hợp lệ.");
  const config = mode === "base" ? null : configs[group][mode];
  const label = group + "_q" + q + "_" + mode;
  function showIndexes() {
    printjson(col.getIndexes().map(i => ({ name: i.name, key: i.key })));
  }
  function assertBaseline() {
    const indexes = col.getIndexes();
    if (indexes.length !== 1 || indexes[0].name !== "_id_")
      throw new Error("Còn index phụ; kiểm tra indexes() và dọn thủ công trước khi demo.");
  }
  print("===== " + label + " =====");
  print("Products: " + productCount + " | Variants: " + variantCount);
  print("[BASELINE]"); showIndexes(); assertBaseline();
  let pipeline, filter = {}, projection, sort, limit = 0, expected;
  const descending = q === 3 ? -1 : 1;
  if (group === "T2" && q >= 5) {
    pipeline = _t2PricePipeline(q, price, low, high);
  } else if (group === "T2") {
    sort = { "variants.price": descending };
    if (q !== 4) sort["variants.variant_id"] = descending;
    pipeline = [{ $unwind: "$variants" }, { $sort: sort }];
    if (q !== 1) pipeline.push({ $limit: 100 });
    pipeline.push({ $project: { _id: 0, "variants.variant_id": 1, "variants.price": 1 } });
    expected = q === 1 ? variantCount : 100;
  } else if (group === "T2_product" || group === "T2_product_componded_index") {
    projection = { _id: 1, min_price: 1 };
    sort = { min_price: descending };
    if (q !== 4) sort._id = descending;
    limit = q === 1 ? 0 : 100;
    expected = q === 1 ? productCount : 100;
  } else {
    filter = q === 1 ? { seller_id: 2 } : { seller_id: { $in: Array.from({ length: 50 }, (_, i) => i + 2) } };
    projection = { _id: 1, seller_id: 1, product_name: 1 };
    sort = { product_name: 1, _id: 1 };
  }
  let created = false;
  try {
    if (config) {
      print("[CREATE INDEX] " + config[0]); printjson(config[1]);
      col.createIndex(config[1], { name: config[0] });
      created = true;
      showIndexes();
    }
    print("[QUERY]");
    if (pipeline) printjson(pipeline);
    else printjson({ filter, projection, sort, limit });
    const start = Date.now();
    const cursor = pipeline ? col.aggregate(pipeline) : col.find(filter, projection).sort(sort).limit(limit);
    let n = 0;
    while (cursor.hasNext()) { cursor.next(); n++; }
    const elapsed = Date.now() - start;
    print("[RESULT]");
    print("TimeMs=" + elapsed + " | Returned=" + n);
    if (expected !== undefined && n !== expected) throw new Error("Sai số lượng kết quả.");
    if (group === "T3" && n !== col.countDocuments(filter)) throw new Error("Sai số lượng kết quả.");
    let command;
    if (pipeline) command = { aggregate: "products", pipeline, cursor: {} };
    else {
      command = { find: "products", filter, projection, sort };
      if (limit > 0) command.limit = limit;
    }
    const e = database.runCommand({ explain: command, verbosity: "executionStats" });
    if (e.ok !== 1) throw new Error("Explain failed: " + e.errmsg);
    const c = (e.stages || []).find(s => s.$cursor)?.$cursor || e;
    const s = c.executionStats || {};
    if (s.totalDocsExamined === undefined || s.totalKeysExamined === undefined)
      throw new Error("Không đọc được executionStats.");
    const stages = [];
    function walk(node) {
      if (!node || typeof node !== "object") return;
      if (typeof node.stage === "string") stages.push(node.stage);
      for (const value of Object.values(node)) if (value && typeof value === "object") walk(value);
    }
    walk(c.queryPlanner?.winningPlan);
    for (const stage of e.stages || []) {
      const name = Object.keys(stage).find(k => k.startsWith("$"));
      if (name && name !== "$cursor") {
        stages.push(name);
        if (stage.nReturned !== undefined) print(name + " | Returned=" + stage.nReturned);
      }
    }
    print((pipeline ? "CursorExplainMs=" : "ExplainMs=") + s.executionTimeMillis +
          " | DocsExamined=" + s.totalDocsExamined + " | KeysExamined=" + s.totalKeysExamined);
    print("Plan=" + [...new Set(stages)].join(" > "));
  } finally {
    if (created) {
      print("[DROP INDEX] " + config[0]);
      col.dropIndex(config[0]);
    }
    print("[FINAL INDEXES]"); showIndexes(); assertBaseline();
  }
  print(label + " COMPLETE");
}

function T2_q5_q6(price = 100000, low = 100000, high = 200000) {
  T2_q5_base(price);
  T2_q5_index(price);
  T2_q6_base(low, high);
  T2_q6_index(low, high);
}

function T2_q5_base(price = 100000) { _demoSingle("T2", 5, "base", price); }

function T2_q5_index(price = 100000) { _demoSingle("T2", 5, "index", price); }

function T2_q6_base(low = 100000, high = 200000) { _demoSingle("T2", 6, "base", 100000, low, high); }

function T2_q6_index(low = 100000, high = 200000) { _demoSingle("T2", 6, "index", 100000, low, high); }
T2_q5_q6();
})();
