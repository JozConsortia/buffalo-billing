@echo off
rem Copy this file to supabase.local.bat (that copy stays on this PC and is never uploaded) and fill in your project.
rem Supabase dashboard: Project -> Connect -> "Session pooler" (works on every network). Use the JDBC form:
set DB_URL=jdbc:postgresql://aws-0-YOUR-REGION.pooler.supabase.com:5432/postgres?sslmode=require
set DB_USERNAME=postgres.YOUR-PROJECT-REF
set DB_PASSWORD=YOUR-DATABASE-PASSWORD
rem Supabase free plan allows few connections - keep the pool small.
set DB_POOL_SIZE=5
