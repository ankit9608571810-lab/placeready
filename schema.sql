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

-- ADMIN-CREATED INTERVIEW EVENTS
CREATE TABLE IF NOT EXISTS interview_events (
 id SERIAL PRIMARY KEY,
 created_by INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 type TEXT NOT NULL CHECK(type IN ('Coding round','Technical interview','HR interview','System design')),
 company TEXT,
 interviewer TEXT NOT NULL,
 scheduled_at TIMESTAMPTZ NOT NULL,
 duration_minutes INT NOT NULL DEFAULT 30 CHECK(duration_minutes BETWEEN 10 AND 240),
 notes TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- STUDENTS ASSIGNED TO EACH INTERVIEW
CREATE TABLE IF NOT EXISTS interview_assignments (
 id SERIAL PRIMARY KEY,
 interview_id INT NOT NULL REFERENCES interview_events(id) ON DELETE CASCADE,
 student_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 status TEXT NOT NULL DEFAULT 'Scheduled'
   CHECK(status IN ('Scheduled','Completed','Cancelled')),
 score INT CHECK(score BETWEEN 1 AND 10),
 feedback TEXT,
 UNIQUE(interview_id,student_id)
);

CREATE INDEX IF NOT EXISTS interview_events_date
 ON interview_events(scheduled_at);

CREATE INDEX IF NOT EXISTS interview_assignments_student
 ON interview_assignments(student_id,interview_id);


-- PLACE READY ONLINE ASSESSMENT SYSTEM

CREATE TABLE IF NOT EXISTS assessments (
 id SERIAL PRIMARY KEY,
 created_by INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 3 AND 150),
 description TEXT,
 status TEXT NOT NULL DEFAULT 'Draft'
   CHECK(status IN ('Draft','Published','Closed')),
 starts_at TIMESTAMPTZ NOT NULL,
 deadline_at TIMESTAMPTZ NOT NULL,
 time_limit_minutes INT NOT NULL
   CHECK(time_limit_minutes BETWEEN 1 AND 240),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK(deadline_at > starts_at)
);

CREATE TABLE IF NOT EXISTS assessment_questions (
 id SERIAL PRIMARY KEY,
 assessment_id INT NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
 question_order INT NOT NULL CHECK(question_order > 0),
 type TEXT NOT NULL
   CHECK(type IN ('MCQ','Coding','Technical','HR')),
 question TEXT NOT NULL CHECK(length(trim(question)) > 0),
 options JSONB,
 correct_option TEXT,
 marks NUMERIC(6,2) NOT NULL DEFAULT 1 CHECK(marks > 0),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(assessment_id,question_order),
 CHECK(
   (type = 'MCQ' AND jsonb_typeof(options) = 'array'
      AND jsonb_array_length(options) >= 2
      AND correct_option IS NOT NULL)
   OR
   (type <> 'MCQ' AND options IS NULL AND correct_option IS NULL)
 )
);

CREATE TABLE IF NOT EXISTS assessment_assignments (
 id SERIAL PRIMARY KEY,
 assessment_id INT NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
 student_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 status TEXT NOT NULL DEFAULT 'Assigned'
   CHECK(status IN ('Assigned','In Progress','Submitted','Expired')),
 started_at TIMESTAMPTZ,
 expires_at TIMESTAMPTZ,
 submitted_at TIMESTAMPTZ,
 auto_score NUMERIC(8,2) NOT NULL DEFAULT 0 CHECK(auto_score >= 0),
 manual_score NUMERIC(8,2) NOT NULL DEFAULT 0 CHECK(manual_score >= 0),
 feedback TEXT,
 UNIQUE(assessment_id,student_id)
);

CREATE TABLE IF NOT EXISTS assessment_answers (
 id SERIAL PRIMARY KEY,
 assignment_id INT NOT NULL
   REFERENCES assessment_assignments(id) ON DELETE CASCADE,
 question_id INT NOT NULL
   REFERENCES assessment_questions(id) ON DELETE CASCADE,
 answer TEXT,
 marks_awarded NUMERIC(6,2) CHECK(marks_awarded >= 0),
 feedback TEXT,
 evaluated_at TIMESTAMPTZ,
 UNIQUE(assignment_id,question_id)
);

CREATE INDEX IF NOT EXISTS assessments_status_deadline
 ON assessments(status,deadline_at);

CREATE INDEX IF NOT EXISTS assessment_questions_assessment
 ON assessment_questions(assessment_id,question_order);

CREATE INDEX IF NOT EXISTS assessment_assignments_student
 ON assessment_assignments(student_id,status);

CREATE INDEX IF NOT EXISTS assessment_answers_assignment
 ON assessment_answers(assignment_id);
