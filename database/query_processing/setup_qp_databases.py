#!/usr/bin/env python3
"""
Khởi tạo và nạp dữ liệu V1 riêng cho phần Demo Query Processing:
  - SQL Server : BKPEE_QP_DB  (từ database/v1/01_schema.sql + 03_seed_large.sql)
  - MongoDB    : bkpee_qp_db  (từ database/v1/setup_mongodb.py --mode large)

Mục đích: Tách riêng hoàn toàn khỏi BKPEE_DB (Web App V2), bkpee_db và BKPEE_INDEX_DB
          để nhiều thành viên có thể demo trên cùng 1 máy mà không ghi đè dữ liệu nhau.

Cách chạy từ thư mục gốc dự án:
  python database/query_processing/setup_qp_databases.py
  python database/query_processing/setup_qp_databases.py --sql-server localhost,1433
  python database/query_processing/setup_qp_databases.py --skip-mongo
  python database/query_processing/setup_qp_databases.py --skip-sql
"""

import argparse
import importlib.util
import os
import subprocess
import sys
import tempfile
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

ROOT_DIR = Path(__file__).resolve().parents[2]
V1_DIR = ROOT_DIR / "database" / "v1"

SQL_DB_NAME = "BKPEE_QP_DB"
MONGO_DB_NAME = "bkpee_qp_db"


def run_sql_file(src_path: Path, sql_server: str, sql_user: str | None, sql_password: str | None) -> None:
    sql_text = src_path.read_text(encoding="utf-8")
    rewritten = sql_text.replace("BKPEE_DB", SQL_DB_NAME)

    with tempfile.NamedTemporaryFile("w", suffix=".sql", delete=False, encoding="utf-8") as tf:
        tf.write(rewritten)
        temp_path = tf.name

    try:
        cmd = ["sqlcmd", "-S", sql_server, "-C", "-b", "-i", temp_path]
        if sql_user:
            cmd.extend(["-U", sql_user, "-P", sql_password or ""])
        else:
            cmd.append("-E")

        print(f"[*] SQL Server -> chạy {src_path.name} vào database {SQL_DB_NAME} ({sql_server})...")
        res = subprocess.run(cmd, text=True, encoding="utf-8", errors="replace")
        if res.returncode != 0:
            raise RuntimeError(f"sqlcmd thất bại khi chạy {src_path.name} (exit code {res.returncode})")
    finally:
        if os.path.exists(temp_path):
            os.unlink(temp_path)


def setup_sql(sql_server: str, sql_user: str | None, sql_password: str | None) -> None:
    schema_file = V1_DIR / "01_schema.sql"
    seed_file = V1_DIR / "03_seed_large.sql"
    if not schema_file.exists() or not seed_file.exists():
        raise FileNotFoundError(f"Không tìm thấy script V1 trong {V1_DIR}")

    run_sql_file(schema_file, sql_server, sql_user, sql_password)
    run_sql_file(seed_file, sql_server, sql_user, sql_password)
    print(f"[+] Hoàn tất tạo & nạp SQL Server database: {SQL_DB_NAME}")


def setup_mongo(mongo_uri: str) -> None:
    setup_py = V1_DIR / "setup_mongodb.py"
    if not setup_py.exists():
        raise FileNotFoundError(f"Không tìm thấy {setup_py}")

    spec = importlib.util.spec_from_file_location("bkpee_v1_setup_mongodb", setup_py)
    mod = importlib.util.module_from_spec(spec)
    assert spec and spec.loader
    spec.loader.exec_module(mod)

    mod.MONGO_URI = mongo_uri
    mod.DB_NAME = MONGO_DB_NAME

    client, db = mod.get_db()
    try:
        print(f"[*] MongoDB -> nạp dữ liệu large vào database {MONGO_DB_NAME} ({mongo_uri})...")
        mod.seed_large(db)
        print(f"[+] Hoàn tất tạo & nạp MongoDB database: {MONGO_DB_NAME}")
        for name in sorted(db.list_collection_names()):
            print(f"    - {name:<20}: {db[name].count_documents({}):>6} documents")
    finally:
        client.close()


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Tạo & seed riêng BKPEE_QP_DB (SQL Server) và bkpee_qp_db (MongoDB) cho Demo Query Processing"
    )
    parser.add_argument("--sql-server", default="localhost,1433", help="SQL Server instance (mặc định: localhost,1433)")
    parser.add_argument("--sql-user", default=None, help="SQL login (bỏ trống để dùng Windows Authentication -E)")
    parser.add_argument("--sql-password", default=None, help="Mật khẩu SQL login (nếu dùng --sql-user)")
    parser.add_argument("--mongo-uri", default="mongodb://localhost:27017/", help="MongoDB URI (mặc định: mongodb://localhost:27017/)")
    parser.add_argument("--skip-sql", action="store_true", help="Bỏ qua bước tạo/seed SQL Server")
    parser.add_argument("--skip-mongo", action="store_true", help="Bỏ qua bước tạo/seed MongoDB")
    args = parser.parse_args()

    print("======================================================================")
    print(f"SETUP QUERY PROCESSING DATABASES ({SQL_DB_NAME} & {MONGO_DB_NAME})")
    print("Lưu ý: Không đụng tới BKPEE_DB (V2), bkpee_db hay BKPEE_INDEX_DB.")
    print("======================================================================")

    if not args.skip_sql:
        setup_sql(args.sql_server, args.sql_user, args.sql_password)
    if not args.skip_mongo:
        setup_mongo(args.mongo_uri)

    print("\n[+] Sẵn sàng demo Query Processing!")
    print("    - SQL Server: mở database/query_processing/sqlserver_query_processing.sql trong SSMS (Ctrl+M -> F5)")
    print('    - MongoDB   : mongosh "mongodb://localhost:27017/bkpee_qp_db" database/query_processing/mongodb_query_processing.js')


if __name__ == "__main__":
    main()
