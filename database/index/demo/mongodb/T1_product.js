// T1_product - Thời gian tạo và dung lượng index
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
})();
