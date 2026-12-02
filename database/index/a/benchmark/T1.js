// T1 - Thời gian tạo và dung lượng index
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

  const index = "IX_EXP_T1_VariantPrice";
  drop(index);
  baseline();
  try {
    const times = [], sizes = [];
    for (let i = 0; i <= 3; i++) {
      // Tạo Multikey Index trên products.variants.price.
      const start = Date.now();
      col.createIndex({ "variants.price": 1 }, { name: index });
      const elapsed = Date.now() - start;
      const stats = col.getDB().runCommand({ collStats: "products", scale: 1024 });
      const size = Number(stats.indexSizes[index]);
      if (!Number.isFinite(size)) throw new Error("Không đọc được dung lượng index.");
      print("T1 | " + (i === 0 ? "WARMUP" : "RUN " + i) + " | CreateIndexMs=" + elapsed + " | IndexKiB=" + size);
      if (i > 0) { times.push(elapsed); sizes.push(size); }
      drop(index);
    }
    print("T1 | MEDIAN | CreateIndexMs=" + median(times) + " | IndexKiB=" + median(sizes));
  } finally { drop(index); }
  printjson(col.getIndexes().map(i => ({ name: i.name, key: i.key })));
  print("T1 COMPLETE");
})();
