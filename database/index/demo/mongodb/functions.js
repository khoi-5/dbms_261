

// load("D:/MongoDB_Demo_Functions/functions.js")
// T1 - Thời gian tạo và dung lượng index
// Chạy trong mongosh của MongoDB Compass. Mỗi cấu hình đo một lần.
function T1() {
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

  const index = "IX_EXP_T1_VariantPrice";
  drop(index);
  baseline();
  try {
    // Tạo Multikey Index trên products.variants.price.
    const start = Date.now();
    col.createIndex({ "variants.price": 1 }, { name: index });
    const elapsed = Date.now() - start;
    const stats = col.getDB().runCommand({ collStats: "products", scale: 1024 });
    print("CreateIndexMs=" + elapsed + " | IndexKiB=" + stats.indexSizes[index]);
    printjson(col.getIndexes());
  } finally { drop(index); }
  print("T1 COMPLETE");
}

// T1_product - Thời gian tạo và dung lượng index
// Chạy trong mongosh của MongoDB Compass. Mỗi cấu hình đo một lần.
function T1_product() {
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

  const index = "IX_EXP_T1_MinPrice";
  drop(index);
  baseline();
  try {
    // Tạo Single-field Index trên products.min_price.
    const start = Date.now();
    col.createIndex({ "min_price": 1 }, { name: index });
    const elapsed = Date.now() - start;
    const stats = col.getDB().runCommand({ collStats: "products", scale: 1024 });
    print("CreateIndexMs=" + elapsed + " | IndexKiB=" + stats.indexSizes[index]);
    printjson(col.getIndexes());
  } finally { drop(index); }
  print("T1_product COMPLETE");
}

// T2 - Ảnh hưởng của index đến sắp xếp
// Chạy trong mongosh của MongoDB Compass. Mỗi cấu hình đo một lần.
function T2() {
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
    print(label);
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
    // Tạo index trên products.variants.price.
    col.createIndex({ "variants.price": 1 }, { name: index });
    phase("AFTER");
  } finally { drop(index); }
  print("T2 COMPLETE");
}

// T2_product - Ảnh hưởng của index đến sắp xếp
// Chạy trong mongosh của MongoDB Compass. Mỗi cấu hình đo một lần.
function T2_product() {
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
    print(label);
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

  const index = "IX_EXP_T2_MinPrice";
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
    // Tạo index trên products.min_price.
    col.createIndex({ "min_price": 1 }, { name: index });
    phase("AFTER");
  } finally { drop(index); }
  printjson(col.getIndexes().map(i => ({ name: i.name, key: i.key })));
  print("T2_product COMPLETE");
}

// T3 - Thứ tự khóa trong Compound Index
// Chạy trong mongosh của MongoDB Compass. Mỗi cấu hình đo một lần.
function T3() {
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
    print(label);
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
    run(label + " | EQ_SELLER", { seller_id: 2 }, projection, sort);

    // Lọc products có seller_id từ 2 đến 51, sắp xếp theo product_name và _id tăng dần.
    run(label + " | MULTI_SELLER", { seller_id: { $in: sellers } }, projection, sort);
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
}

// T4 - Chi phí ghi phần tử trong mảng variants
// Chạy trong mongosh của MongoDB Compass. Mỗi cấu hình đo một lần.
function T4() {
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

  const own = ["IX_EXP_T4_VariantPrice", "IX_EXP_T4_VariantId", "IX_EXP_T4_VariantPriceId"];
  own.forEach(drop); baseline();
  // Chọn 100 document có variants; mỗi document thêm một phần tử tạm.
  const originals = col.find({ "variants.0": { $exists: true } },
    { _id: 1, variants: 1 }).sort({ _id: 1 }).limit(100).toArray();
  const ids = Array.from({ length: 100 }, (_, i) => -i - 1);
  if (originals.length !== 100 || col.countDocuments({ "variants.variant_id": { $in: ids } }))
    throw new Error("Không đủ dữ liệu hoặc variant_id tạm đã tồn tại.");
  // Giá tạm nằm giữa min/max hiện tại, tồn kho 0 để không đổi các trường tổng hợp.
  const temp = originals.map((p, i) => {
    const prices = p.variants.map(v => Number(v.price));
    const lo = Math.min(...prices), hi = Math.max(...prices);
    if (!Number.isFinite(lo) || hi - lo < 2) throw new Error("Khoảng giá không phù hợp.");
    return { ...p.variants[0], variant_id: ids[i], variant_name: "INDEX T4 TEMP",
      price: lo + 1, quantity_stock: 0 };
  });
  function phase(label) {
    try {
      // Thêm 100 phần tử vào variants bằng $push (100 document, bulkWrite).
      const inserts = originals.map((p, i) => ({ updateOne: {
        filter: { _id: p._id }, update: { $push: { variants: temp[i] } } } }));
      let start = Date.now();
      const a = col.bulkWrite(inserts, { ordered: true });
      const insertMs = Date.now() - start;
      // Tăng price của 100 phần tử vừa thêm lên 1.
      const updates = originals.map((p, i) => ({ updateOne: {
        filter: { _id: p._id, "variants.variant_id": ids[i] },
        update: { $inc: { "variants.$.price": 1 } } } }));
      start = Date.now();
      const b = col.bulkWrite(updates, { ordered: true });
      const updateMs = Date.now() - start;
      if (a.modifiedCount !== 100 || b.modifiedCount !== 100)
        throw new Error("Thao tác không đủ 100 phần tử.");
      print(label + " | Insert100VariantsMs=" + insertMs + " | Update100VariantsMs=" + updateMs);
    } finally {
      // Chỉ xóa các phần tử tạm, giữ nguyên phần tử gốc.
      col.updateMany({ _id: { $in: originals.map(p => p._id) } },
        { $pull: { variants: { variant_id: { $in: ids } } } });
    }
  }
  try {
    phase("BEFORE");
    col.createIndex({ "variants.price": 1 }, { name: own[0] });
    col.createIndex({ "variants.variant_id": 1 }, { name: own[1] });
    col.createIndex({ "variants.price": 1, "variants.variant_id": 1 }, { name: own[2] });
    phase("AFTER - 3 INDEXES");
  } finally { own.forEach(drop); }
  print("T4 COMPLETE | Temporary variants=" + col.countDocuments({ "variants.variant_id": { $in: ids } }));
}

// T4' - Chi phí ghi document trong products
// Chạy trong mongosh của MongoDB Compass. Mỗi cấu hình đo một lần.
function T4_product() {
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

  const own = ["IX_EXP_T4_MinPrice", "IX_EXP_T4_Seller", "IX_EXP_T4_SellerPrice"];
  own.forEach(drop); baseline();
  const originals = col.find({}, { _id: 1, product_name: 1, seller_id: 1, category_id: 1,
    min_price: 1, max_price: 1, variants: 1 }).sort({ _id: 1 }).limit(100).toArray();
  const ids = Array.from({ length: 100 }, (_, i) => -i - 1);
  if (originals.length !== 100 || col.countDocuments({ _id: { $in: ids } }))
    throw new Error("Không đủ dữ liệu hoặc _id tạm đã tồn tại.");
  const inserted = originals.map((p, i) => ({ ...p, _id: ids[i],
    product_name: "INDEX T4 TEMP " + (i + 1), min_price: 150000 + i,
    max_price: 450000 + i, variants: [] }));
  function phase(label) {
    try {
      // Thêm 100 document tạm vào products.
      let start = Date.now();
      col.insertMany(inserted, { ordered: true });
      const insertMs = Date.now() - start;
      // Tăng min_price của 100 document vừa thêm lên 1.
      start = Date.now();
      const r = col.updateMany({ _id: { $in: ids } }, { $inc: { min_price: 1 } });
      const updateMs = Date.now() - start;
      if (r.modifiedCount !== 100) throw new Error("UPDATE không đủ 100 document.");
      print(label + " | Insert100Ms=" + insertMs + " | Update100Ms=" + updateMs);
    } finally { col.deleteMany({ _id: { $in: ids } }); }
  }
  try {
    phase("BEFORE");
    col.createIndex({ min_price: 1 }, { name: own[0] });
    col.createIndex({ seller_id: 1 }, { name: own[1] });
    col.createIndex({ seller_id: 1, min_price: 1 }, { name: own[2] });
    phase("AFTER - 3 INDEXES");
  } finally { own.forEach(drop); }
  print("T4_product COMPLETE | Products=" + col.countDocuments({}));
}

// Kiểm tra số document và số phần tử variants.
function dataset() {
  const col = db.getSiblingDB("bkpee_index_db").products;
  print("Products: " + col.countDocuments({}));
  const result = col.aggregate([
    { $project: { n: { $size: "$variants" } } },
    { $group: { _id: null, total: { $sum: "$n" } } }
  ]).toArray();
  print("Variants: " + (result[0]?.total ?? 0));
}

// Xem index hiện tại, không thay đổi dữ liệu.
function indexes() {
  const col = db.getSiblingDB("bkpee_index_db").products;
  printjson(col.getIndexes());
}

print("MongoDB Demo ready: T1(), T1_product(), T2(), T2_product(), T3(), T4(), T4_product()");
print("Kiem tra: dataset(), indexes()");
