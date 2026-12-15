#!/usr/bin/env bash
# 權限測試：在一個空的本機 Postgres（16 以上）重建資料庫、套用所有遷移，然後以各種角色檢查能做與不能做的事。
# 用法：PGHOST=... PGUSER=postgres bash supabase/tests/permissions/run.sh
set -euo pipefail
cd "$(dirname "$0")"
DB=${TEST_DB:-perm_test}
psql -q -c "drop database if exists $DB" -c "create database $DB"
P="psql -d $DB -q -v ON_ERROR_STOP=1"
$P -f stub.sql
for f in ../../migrations/*.sql; do sed 's/^create extension if not exists pg_net.*$//' "$f" | $P; done
$P -c "grant select, insert, update, delete on all tables in schema public to anon, authenticated;"
$P -f seed.sql
TEST_DB=$DB bash checks.sh
