// T4 - Chi phí ghi phần tử trong mảng variants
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
  function oneRun(label) {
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
      return [insertMs, updateMs];
    } finally {
      // Chỉ xóa các phần tử tạm, giữ nguyên phần tử gốc.
      col.updateMany({ _id: { $in: originals.map(p => p._id) } },
        { $pull: { variants: { variant_id: { $in: ids } } } });
    }
  }
  function phase(label) {
    const inserts = [], updates = [];
    for (let i = 0; i <= 3; i++) {
      const [a,b] = oneRun(label + " | " + (i === 0 ? "WARMUP" : "RUN " + i));
      if (col.countDocuments({ "variants.variant_id": { $in: ids } }) !== 0)
        throw new Error("Còn variants tạm sau khi dọn.");
      if (i > 0) { inserts.push(a); updates.push(b); }
    }
    print(label + " | MEDIAN | Insert100VariantsMs=" + median(inserts) + " | Update100VariantsMs=" + median(updates));
  }
  try {
    phase("BEFORE");
    col.createIndex({ "variants.price": 1 }, { name: own[0] });
    col.createIndex({ "variants.variant_id": 1 }, { name: own[1] });
    col.createIndex({ "variants.price": 1, "variants.variant_id": 1 }, { name: own[2] });
    phase("AFTER - 3 INDEXES");
  } finally { own.forEach(drop); }
  const finalCount = col.aggregate([
    { $project: { n: { $size: "$variants" } } },
    { $group: { _id: null, total: { $sum: "$n" } } }
  ]).toArray()[0]?.total ?? 0;
  if (finalCount !== variantCount || col.countDocuments({}) !== productCount)
    throw new Error("Số lượng dữ liệu sau khi dọn không khớp.");
  print("Final products=" + productCount + " | Final variants=" + finalCount);
  printjson(col.getIndexes().map(i => ({ name: i.name, key: i.key })));
  print("T4 COMPLETE | Temporary variants=" + col.countDocuments({ "variants.variant_id": { $in: ids } }));
})();
