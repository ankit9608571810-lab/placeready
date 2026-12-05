CREATE TABLE IF NOT EXISTS users(
 id SERIAL PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
 role TEXT NOT NULL DEFAULT 'student' CHECK(role IN('student','admin')),
 branch TEXT NOT NULL, cgpa NUMERIC(4,2) NOT NULL CHECK(cgpa BETWEEN 0 AND 10), backlogs INT NOT NULL DEFAULT 0 CHECK(backlogs>=0),
 created_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS problems(
 id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES users ON DELETE CASCADE, title TEXT NOT NULL,
 topic TEXT NOT NULL, difficulty TEXT NOT NULL CHECK(difficulty IN('Easy','Medium','Hard')), solved_on DATE NOT NULL DEFAULT CURRENT_DATE);
CREATE INDEX IF NOT EXISTS problems_user ON problems(user_id, solved_on);
CREATE TABLE IF NOT EXISTS companies(
 id SERIAL PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL, package_lpa NUMERIC(5,1) NOT NULL,
 min_cgpa NUMERIC(4,2) NOT NULL, max_backlogs INT NOT NULL DEFAULT 0, branches TEXT[] NOT NULL, drive_date DATE NOT NULL);
CREATE TABLE IF NOT EXISTS mocks(
 id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES users ON DELETE CASCADE, type TEXT NOT NULL,
 company TEXT, interviewer TEXT NOT NULL, scheduled_at TIMESTAMPTZ NOT NULL, done BOOLEAN NOT NULL DEFAULT false,
 score INT CHECK(score BETWEEN 1 AND 10));
CREATE INDEX IF NOT EXISTS mocks_user ON mocks(user_id, scheduled_at);
INSERT INTO companies(name,role,package_lpa,min_cgpa,max_backlogs,branches,drive_date)
SELECT * FROM (VALUES
 ('Northwind Tech','SDE',12,7.5,0,ARRAY['CSE','IT','ECE'],DATE '2026-12-18'),
 ('Helix Analytics','Data Analyst',9,7,1,ARRAY['CSE','IT','ECE','EEE'],DATE '2026-12-22'),
 ('Lumen Cloud','Backend Engineer',18,8.2,0,ARRAY['CSE','IT'],DATE '2027-01-12')) v
WHERE NOT EXISTS(SELECT 1 FROM companies);

ALTER TABLE users ADD COLUMN IF NOT EXISTS leetcode_username TEXT;
ALTER TABLE problems ADD COLUMN IF NOT EXISTS slug TEXT;
ALTER TABLE problems ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'manual';
CREATE UNIQUE INDEX IF NOT EXISTS problems_user_slug ON problems(user_id,slug) WHERE slug IS NOT NULL;
CREATE TABLE IF NOT EXISTS company_problems(
 id SERIAL PRIMARY KEY, company_id INT NOT NULL REFERENCES companies ON DELETE CASCADE,
 slug TEXT NOT NULL, title TEXT NOT NULL, topic TEXT NOT NULL,
 difficulty TEXT NOT NULL CHECK(difficulty IN('Easy','Medium','Hard')), frequency INT NOT NULL DEFAULT 1,
 UNIQUE(company_id,slug));
-- SAMPLE DATA ONLY: replace with the questions each company really asked (from past drives, alumni, your placement cell).
INSERT INTO company_problems(company_id,slug,title,topic,difficulty,frequency)
SELECT c.id,v.slug,v.title,v.topic,v.diff,v.f FROM companies c JOIN (VALUES
 ('Northwind Tech','two-sum','Two Sum','Arrays','Easy',5),
 ('Northwind Tech','longest-substring-without-repeating-characters','Longest Substring Without Repeating Characters','Strings','Medium',4),
 ('Northwind Tech','binary-tree-level-order-traversal','Binary Tree Level Order Traversal','Trees','Medium',3),
 ('Northwind Tech','number-of-islands','Number of Islands','Graphs','Medium',4),
 ('Lumen Cloud','coin-change','Coin Change','DP','Medium',5),
 ('Lumen Cloud','course-schedule','Course Schedule','Graphs','Medium',4),
 ('Lumen Cloud','merge-intervals','Merge Intervals','Arrays','Medium',3),
 ('Helix Analytics','second-highest-salary','Second Highest Salary','SQL','Medium',5),
 ('Helix Analytics','department-highest-salary','Department Highest Salary','SQL','Medium',4)
) v(cname,slug,title,topic,diff,f) ON c.name=v.cname
ON CONFLICT DO NOTHING;
