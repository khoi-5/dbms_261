// ==============================================================================
// BTL HỆ QUẢN TRỊ CSDL (CO3021) - DEMO QUERY PROCESSING (MONGODB)
// File: mongodb_query_processing.js
// Hệ quản trị: MongoDB 9.0.4 (bkpee_qp_db - V1)
// Chuẩn bị DB: python database/query_processing/setup_qp_databases.py
// Mục đích: Chạy 3 kịch bản Aggregation Pipeline kèm explain("executionStats")
//           tương đương với sqlserver_query_processing.sql
// Cách chạy: mongosh "mongodb://localhost:27017/bkpee_qp_db" database/query_processing/mongodb_query_processing.js
// ==============================================================================

const dbName = "bkpee_qp_db";
const currentDb = db.getSiblingDB(dbName);
const RUNS = 5;

function benchmark(label, fn) {
  // 1 warm-up run (excluded from timing for fair Warm Cache comparison)
  fn();
  let lastResult = null;
  const times = [];
  for (let i = 0; i < RUNS; i++) {
    const t0 = Date.now();
    lastResult = fn();
    times.push(Date.now() - t0);
  }
  const avg = (times.reduce((a, b) => a + b, 0) / times.length).toFixed(2);
  print(`\n>>> ${label}`);
  print(`    Warm Cache (${RUNS}x): [${times.join(", ")}] ms | Avg: ${avg} ms | Rows: ${lastResult.length}`);
  printjson(lastResult.slice(0, 5));
}

function findPlanStage(plan) {
  if (!plan) return "UNKNOWN";
  if (plan.stage === "IXSCAN" || plan.stage === "COLLSCAN") return plan.stage;
  if (plan.inputStage) return `${plan.stage} -> ${findPlanStage(plan.inputStage)}`;
  if (plan.inputStages) return `${plan.stage}(${plan.inputStages.map(findPlanStage).join(", ")})`;
  return plan.stage;
}

function summarizeExplain(label, explainDoc) {
  print(`\n--- EXPLAIN: ${label} ---`);
  if (explainDoc.stages && explainDoc.stages.length > 0) {
    const first = explainDoc.stages[0];
    const cursor = first.$cursor;
    if (cursor && cursor.executionStats) {
      print(`    Winning Plan      : ${findPlanStage(cursor.queryPlanner.winningPlan)}`);
      print(`    Docs Examined     : ${cursor.executionStats.totalDocsExamined}`);
      print(`    Keys Examined     : ${cursor.executionStats.totalKeysExamined}`);
      print(`    Cursor nReturned  : ${cursor.executionStats.nReturned}`);
      print(`    Cursor Time (ms)  : ${cursor.executionStats.executionTimeMillis}`);
    }
    print(`    Pipeline Stages   : ${explainDoc.stages.map(s => Object.keys(s)[0]).join(" -> ")}`);
  } else if (explainDoc.executionStats) {
    print(`    Winning Plan      : ${findPlanStage(explainDoc.queryPlanner.winningPlan)}`);
    print(`    Docs Examined     : ${explainDoc.executionStats.totalDocsExamined}`);
    print(`    Keys Examined     : ${explainDoc.executionStats.totalKeysExamined}`);
    print(`    nReturned         : ${explainDoc.executionStats.nReturned}`);
    print(`    Execution Time    : ${explainDoc.executionStats.executionTimeMillis} ms`);
  }
}

print("======================================================================");
print("DEMO QUERY PROCESSING - MONGODB (bkpee_qp_db, Warm Cache)");
print(`MongoDB Server Version: ${currentDb.version()}`);
print("======================================================================");

// ------------------------------------------------------------------------------
// DEMO 1: Doanh thu theo tháng năm 2026 của người bán Seller_ID = 5 (DELIVERED)
// So sánh Q1a ($match sau $unwind) vs Q1b (đẩy $match lên đầu -> IXSCAN)
// ------------------------------------------------------------------------------
const q1Unoptimized = [
  { $unwind: "$shop_orders" },
  { $unwind: "$shop_orders.items" },
  {
    $match: {
      "shop_orders.seller_id": 5,
      "shop_orders.delivery_status": "DELIVERED",
      order_time: {
        $gte: new Date("2026-01-01T00:00:00Z"),
        $lt:  new Date("2027-01-01T00:00:00Z")
      }
    }
  },
  {
    $group: {
      _id: { year: { $year: "$order_time" }, month: { $month: "$order_time" } },
      orders: { $addToSet: "$shop_orders.shop_order_id" },
      total_items_sold: { $sum: "$shop_orders.items.quantity" },
      monthly_revenue: { $sum: "$shop_orders.items.line_total" }
    }
  },
  {
    $project: {
      _id: 0,
      year: "$_id.year",
      month: "$_id.month",
      total_orders: { $size: "$orders" },
      total_items_sold: 1,
      monthly_revenue: 1
    }
  },
  { $sort: { year: 1, month: 1 } }
];

const q1Optimized = [
  {
    $match: {
      "shop_orders.seller_id": 5,
      order_time: {
        $gte: new Date("2026-01-01T00:00:00Z"),
        $lt:  new Date("2027-01-01T00:00:00Z")
      }
    }
  },
  { $unwind: "$shop_orders" },
  {
    $match: {
      "shop_orders.seller_id": 5,
      "shop_orders.delivery_status": "DELIVERED"
    }
  },
  { $unwind: "$shop_orders.items" },
  {
    $group: {
      _id: { year: { $year: "$order_time" }, month: { $month: "$order_time" } },
      orders: { $addToSet: "$shop_orders.shop_order_id" },
      total_items_sold: { $sum: "$shop_orders.items.quantity" },
      monthly_revenue: { $sum: "$shop_orders.items.line_total" }
    }
  },
  {
    $project: {
      _id: 0,
      year: "$_id.year",
      month: "$_id.month",
      total_orders: { $size: "$orders" },
      total_items_sold: 1,
      monthly_revenue: 1
    }
  },
  { $sort: { year: 1, month: 1 } }
];

benchmark("Demo 1 - Q1a (Unoptimized: $unwind before $match)", () => currentDb.orders.aggregate(q1Unoptimized).toArray());
summarizeExplain("Q1a Unoptimized", currentDb.orders.explain("executionStats").aggregate(q1Unoptimized));

benchmark("Demo 1 - Q1b (Optimized: $match pushdown before $unwind)", () => currentDb.orders.aggregate(q1Optimized).toArray());
summarizeExplain("Q1b Optimized", currentDb.orders.explain("executionStats").aggregate(q1Optimized));

// ------------------------------------------------------------------------------
// DEMO 2: Thống kê chi tiêu theo danh mục toàn hệ thống năm 2026
// (2 tầng $lookup: orders -> products -> categories)
// ------------------------------------------------------------------------------
const q2CategorySpending = [
  {
    $match: {
      order_time: {
        $gte: new Date("2026-01-01T00:00:00Z"),
        $lt:  new Date("2027-01-01T00:00:00Z")
      }
    }
  },
  { $unwind: "$shop_orders" },
  { $match: { "shop_orders.delivery_status": { $nin: ["CANCELLED", "RETURNED"] } } },
  { $unwind: "$shop_orders.items" },
  {
    $lookup: {
      from: "products",
      localField: "shop_orders.items.product_id",
      foreignField: "_id",
      as: "product_doc"
    }
  },
  { $unwind: "$product_doc" },
  {
    $lookup: {
      from: "categories",
      localField: "product_doc.category_id",
      foreignField: "_id",
      as: "category_doc"
    }
  },
  { $unwind: "$category_doc" },
  {
    $group: {
      _id: {
        category_id: "$category_doc._id",
        category_name: "$category_doc.category_name",
        target_type: "$category_doc.target_type"
      },
      order_ids: { $addToSet: "$_id" },
      items_purchased: { $sum: "$shop_orders.items.quantity" },
      total_spent: { $sum: "$shop_orders.items.line_total" }
    }
  },
  {
    $project: {
      _id: 0,
      category_id: "$_id.category_id",
      category_name: "$_id.category_name",
      target_type: "$_id.target_type",
      order_count: { $size: "$order_ids" },
      items_purchased: 1,
      total_spent: 1
    }
  },
  { $sort: { total_spent: -1 } }
];

benchmark("Demo 2 - Q2 (Category Spending 2026 via 2x $lookup)", () => currentDb.orders.aggregate(q2CategorySpending).toArray());
summarizeExplain("Q2 Category Spending", currentDb.orders.explain("executionStats").aggregate(q2CategorySpending));

// ------------------------------------------------------------------------------
// DEMO 3: Biến thể sản phẩm đang áp dụng khuyến mãi (đúng 4 cột như SQL)
// Lưu ý: products đã có Multikey Index {"variants.variant_id": 1}
// ------------------------------------------------------------------------------
const now = new Date();
const q3EligibleProducts = [
  {
    $match: {
      quantity: { $gt: 0 },
      start_date: { $lte: now },
      expiration_date: { $gte: now }
    }
  },
  { $unwind: "$applicable_variant_ids" },
  { $group: { _id: "$applicable_variant_ids" } },
  {
    $lookup: {
      from: "products",
      localField: "_id",
      foreignField: "variants.variant_id",
      as: "product"
    }
  },
  { $unwind: "$product" },
  { $unwind: "$product.variants" },
  {
    $match: {
      $expr: { $eq: ["$product.variants.variant_id", "$_id"] },
      "product.variants.is_active": true,
      "product.variants.quantity_stock": { $gt: 0 }
    }
  },
  {
    $project: {
      _id: 0,
      variant_id: "$_id",
      product_name: "$product.product_name",
      variant_name: "$product.variants.variant_name",
      price: "$product.variants.price"
    }
  },
  { $sort: { variant_id: 1 } }
];

benchmark("Demo 3 - Q3 (Active Promoted Variants - 4 fields)", () => currentDb.promotions.aggregate(q3EligibleProducts).toArray());
summarizeExplain("Q3 Promoted Variants", currentDb.promotions.explain("executionStats").aggregate(q3EligibleProducts));

print("\n======================================================================");
print("[+] HOÀN TẤT DEMO QUERY PROCESSING TRÊN MONGODB!");
print("======================================================================");
