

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
function T2(price = 100000, low = 100000, high = 200000) {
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

    run(label + " | Q5 - PRICE_EQ (" + price + ")", _t2PricePipeline(5, price, low, high));
    run(label + " | Q6 - PRICE_RANGE (" + low + " - " + high + ")", _t2PricePipeline(6, price, low, high));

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



// ===== DEMO TỪNG TRUY VẤN / CẤU HÌNH =====
// Mỗi hàm con đo đúng một lần. T2 bổ sung Q5-Q6.
// Chỉ tạo/xóa index do chính lần gọi này tạo; từ chối chạy nếu còn index phụ.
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

function T2_q1_base() { _demoSingle("T2", 1, "base"); }
function T2_q1_index() { _demoSingle("T2", 1, "index"); }
function T2_q2_base() { _demoSingle("T2", 2, "base"); }
function T2_q2_index() { _demoSingle("T2", 2, "index"); }
function T2_q3_base() { _demoSingle("T2", 3, "base"); }
function T2_q3_index() { _demoSingle("T2", 3, "index"); }
function T2_q4_base() { _demoSingle("T2", 4, "base"); }
function T2_q4_index() { _demoSingle("T2", 4, "index"); }

function T2_product_q1_base() { _demoSingle("T2_product", 1, "base"); }
function T2_product_q1_index() { _demoSingle("T2_product", 1, "index"); }
function T2_product_q2_base() { _demoSingle("T2_product", 2, "base"); }
function T2_product_q2_index() { _demoSingle("T2_product", 2, "index"); }
function T2_product_q3_base() { _demoSingle("T2_product", 3, "base"); }
function T2_product_q3_index() { _demoSingle("T2_product", 3, "index"); }
function T2_product_q4_base() { _demoSingle("T2_product", 4, "base"); }
function T2_product_q4_index() { _demoSingle("T2_product", 4, "index"); }

function T3_q1_base() { _demoSingle("T3", 1, "base"); }
function T3_q1_sellername() { _demoSingle("T3", 1, "sellername"); }
function T3_q1_nameseller() { _demoSingle("T3", 1, "nameseller"); }
function T3_q2_base() { _demoSingle("T3", 2, "base"); }
function T3_q2_sellername() { _demoSingle("T3", 2, "sellername"); }
function T3_q2_nameseller() { _demoSingle("T3", 2, "nameseller"); }



// T2 bổ sung: lọc sản phẩm trước, sau đó lọc chính xác biến thể.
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

function T1_product_componded_index() {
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

  const index = "IX_EXP_T1_MinPriceId";
  drop(index);
  baseline();
  try {
    // Tạo Compound Index trên (min_price, _id).
    const start = Date.now();
    col.createIndex({ min_price: 1, _id: 1 }, { name: index });
    const elapsed = Date.now() - start;
    const stats = col.getDB().runCommand({ collStats: "products", scale: 1024 });
    print("CreateIndexMs=" + elapsed + " | IndexKiB=" + stats.indexSizes[index]);
    printjson(col.getIndexes());
  } finally { drop(index); }
  print("T1_product_componded_index COMPLETE");
}

function T2_product_componded_index() {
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
}

// Q5/Q6: tham số giá tùy chọn, dùng cùng giá cho Before và After.
function T2_q5_base(price = 100000) { _demoSingle("T2", 5, "base", price); }
function T2_q5_index(price = 100000) { _demoSingle("T2", 5, "index", price); }
function T2_q6_base(low = 100000, high = 200000) { _demoSingle("T2", 6, "base", 100000, low, high); }
function T2_q6_index(low = 100000, high = 200000) { _demoSingle("T2", 6, "index", 100000, low, high); }

// Chạy riêng Q5 và Q6, không cần chạy lại Q1-Q4.
function T2_q5_q6(price = 100000, low = 100000, high = 200000) {
  T2_q5_base(price);
  T2_q5_index(price);
  T2_q6_base(low, high);
  T2_q6_index(low, high);
}

// Kiểm tra phân bố giá để lựa chọn điều kiện có kết quả và đủ tính chọn lọc.
function T2_price_check(price = 100000, low = 100000, high = 200000) {
  const col = db.getSiblingDB("bkpee_index_db").products;
  for (const q of [5, 6]) {
    const pipeline = _t2PricePipeline(q, price, low, high);
    const products = col.countDocuments(pipeline[0].$match);
    const variants = col.aggregate([...pipeline, { $count: "n" }]).toArray()[0]?.n ?? 0;
    print("Q" + q + " | ProductsMatched=" + products + " | VariantsMatched=" + variants);
  }
  print("Các mức giá phổ biến (tối đa 10):");
  printjson(col.aggregate([{ $unwind: "$variants" },
    { $group: { _id: "$variants.price", n: { $sum: 1 } } },
    { $sort: { n: -1, _id: 1 } }, { $limit: 10 }]).toArray());
}
function T2_product_componded_index_q1_base() { _demoSingle("T2_product_componded_index", 1, "base"); }
function T2_product_componded_index_q1_index() { _demoSingle("T2_product_componded_index", 1, "index"); }
function T2_product_componded_index_q2_base() { _demoSingle("T2_product_componded_index", 2, "base"); }
function T2_product_componded_index_q2_index() { _demoSingle("T2_product_componded_index", 2, "index"); }
function T2_product_componded_index_q3_base() { _demoSingle("T2_product_componded_index", 3, "base"); }
function T2_product_componded_index_q3_index() { _demoSingle("T2_product_componded_index", 3, "index"); }
function T2_product_componded_index_q4_base() { _demoSingle("T2_product_componded_index", 4, "base"); }
function T2_product_componded_index_q4_index() { _demoSingle("T2_product_componded_index", 4, "index"); }

print("MongoDB Demo ready: T1(), T1_product(), T2(), T2_product(), T3(), T4(), T4_product()");
print("Bo sung: T2_q5_q6(), T2_price_check(), T1_product_componded_index(), T2_product_componded_index()");
print("Kiem tra: dataset(), indexes()");
