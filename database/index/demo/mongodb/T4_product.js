// T4' - Chi phí ghi document trong products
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
})();
