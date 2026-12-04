// T3 - Thứ tự khóa trong Compound Index
// Chạy trong mongosh của MongoDB Compass. Mỗi cấu hình đo một lần.
(() => {
  const database = db.getSiblingDB("bkpee_index_db");
  const col = database.products;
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
  function run(label, filter, projection, sort, limit = 0) {
    print("\n" + label);
    const start = Date.now();
    let n = 0;
    const cursor = col.find(filter, projection).sort(sort).limit(limit);
    while (cursor.hasNext()) { cursor.next(); n++; }
    print("TimeMs=" + (Date.now() - start) + " | Returned=" + n);

    // Gửi lệnh Explain trực tiếp đến MongoDB Server.
    const command = { find: "products", filter: filter, projection: projection, sort: sort };
    if (limit > 0) command.limit = limit;
    const e = database.runCommand({ explain: command, verbosity: "executionStats" });
    if (e.ok !== 1) throw new Error("Explain failed: " + e.errmsg);
    const s = e.executionStats;
    if (!s || s.totalDocsExamined === undefined || s.totalKeysExamined === undefined) {
      printjson(e);
      throw new Error("Không đọc được executionStats.");
    }
    const stages = [];
    function walk(node) {
      if (!node || typeof node !== "object") return;
      if (typeof node.stage === "string") stages.push(node.stage);
      for (const value of Object.values(node)) if (typeof value === "object") walk(value);
    }
    walk(e.queryPlanner?.winningPlan);
    print("ExplainMs=" + s.executionTimeMillis + " | DocsExamined=" + s.totalDocsExamined +
          " | KeysExamined=" + s.totalKeysExamined + " | Plan=" + [...new Set(stages)].join(" > "));
  }

  const first = "IX_EXP_T3_SellerName", second = "IX_EXP_T3_NameSeller";
  drop(first); drop(second);
  baseline();
  const sellers = Array.from({ length: 50 }, (_, i) => i + 2);
  function phase(label) {
    const projection = { _id: 1, seller_id: 1, product_name: 1 };
    const sort = { product_name: 1, _id: 1 };
    // Lọc products có seller_id = 2, sắp xếp theo product_name và _id tăng dần.
    run(label + " | Q1 - 1_SELLER", { seller_id: 2 }, projection, sort);

    // Lọc products có seller_id từ 2 đến 51, sắp xếp theo product_name và _id tăng dần.
    run(label + " | Q2 - 50_SELLERS", { seller_id: { $in: sellers } }, projection, sort);
  }
  try {
    phase("NO_INDEX");
    col.createIndex({ seller_id: 1, product_name: 1 }, { name: first });
    phase("SELLER_NAME");
    drop(first);
    col.createIndex({ product_name: 1, seller_id: 1 }, { name: second });
    phase("NAME_SELLER");
  } finally { drop(first); drop(second); }
  printjson(col.getIndexes().map(i => ({ name: i.name, key: i.key })));
  print("T3 COMPLETE");
})();
