Chạy trong mongosh của MongoDB Compass.
use bkpee_index_db
load("D:/MongoDB_Demo/functions.js")
Thay đường dẫn bằng đường dẫn thực tế. Nếu load không hoạt động, dán toàn bộ functions.js một lần.
Gọi từng hàm: dataset(), indexes(), T1(), T1_product(), T2(), T2_product(), T3(), T4(), T4_product().
Mỗi cấu hình đo một lần, không warmup. Không chạy các hàm đồng thời.
7 file demo gốc giữ nguyên. functions.js chứa toàn bộ 7 hàm, không phụ thuộc file khác.
