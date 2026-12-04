// T2_product_componded_index - Chạy trực tiếp trong mongosh. Mỗi cấu hình đo một lần.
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

  const index = "IX_EXP_T2_MinPriceId";
  drop(index);
  baseline();
  function phase(label) {
    const projection = { _id: 1, min_price: 1 };
    // Q1: Sắp xếp toàn bộ products theo min_price và _id tăng dần.
    run(label + " | Q1 - SORT_ALL", {}, projection, { min_price: 1, _id: 1 });

    // Q2: Lấy 100 document có min_price thấp nhất, nếu trùng giá thì theo _id tăng dần.
    run(label + " | Q2 - TOP100_ASC", {}, projection, { min_price: 1, _id: 1 }, 100);

    // Q3: Lấy 100 document có min_price cao nhất, nếu trùng giá thì theo _id giảm dần.
    run(label + " | Q3 - TOP100_DESC", {}, projection, { min_price: -1, _id: -1 }, 100);

    // Q4: Lấy 100 document có min_price thấp nhất, chỉ sắp xếp theo min_price.
    run(label + " | Q4 - TOP100_PRICE_ASC", {}, projection, { min_price: 1 }, 100);
  }
  try {
    phase("BEFORE");
    // Tạo Compound Index trên (min_price, _id).
    col.createIndex({ min_price: 1, _id: 1 }, { name: index });
    printjson(col.getIndexes());
    phase("AFTER - COMPOUND");
  } finally { drop(index); }
  printjson(col.getIndexes().map(i => ({ name: i.name, key: i.key })));
  print("T2_product_componded_index COMPLETE");
})();
