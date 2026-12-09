import 'dotenv/config';import express from 'express';import helmet from 'helmet';import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';import bcrypt from 'bcryptjs';
import argon2 from 'argon2';
import {q,pool} from './db.js';import {R as connect} from './connect.js';import {startAutoSync} from './leetcode.js';import {wrap,bad,auth,admin,sign,setCookie,BRANCHES,TOPICS,eligibility} from './util.js';
if(!process.env.JWT_SECRET||process.env.JWT_SECRET.length<24)throw new Error('Set JWT_SECRET (24+ chars) in .env');
const app=express();app.set('trust proxy',1);
app.use((req,res,next)=>{res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');next();});
app.use(helmet(),express.json({limit:'50kb'}),cookieParser(),express.static('public'));
app.use('/api',(req,res,next)=>req.method!=='GET'&&req.method!=='DELETE'&&!req.is('json')?bad(res,'JSON required'):next());
const limiter=rateLimit({windowMs:15*60*1000,limit:20,standardHeaders:true});
const apiLimiter=rateLimit({windowMs:15*60*1000,limit:200,standardHeaders:true});
const A=express.Router();A.use(apiLimiter);app.use('/api',A);
const pub=u=>({id:u.id,name:u.name,email:u.email,role:u.role,branch:u.branch,cgpa:+u.cgpa,backlogs:u.backlogs});
const profileOk=b=>
    b &&
    BRANCHES.includes(b.branch) &&
    Number.isFinite(Number(b.cgpa)) &&
    Number(b.cgpa)>=0 &&
    Number(b.cgpa)<=10 &&
    Number.isInteger(Number(b.backlogs)) &&
    Number(b.backlogs)>=0;

A.post('/auth/signup',limiter,wrap(async(req,res)=>{
 const {name,email,password,branch,cgpa,backlogs=0}=req.body;

if (
    typeof name !== 'string' ||
    !name.trim() ||
    name.trim().length > 100 ||

    typeof email !== 'string' ||
  email.length > 254 ||
  !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||

    typeof password !== 'string' ||
    password.length < 8 ||
    password.length > 128 ||

    !profileOk({branch,cgpa,backlogs})
) {
    return bad(res,'Invalid signup details.');
}
 const e=email.toLowerCase().trim();
 const role=(process.env.ADMIN_EMAILS||'').toLowerCase().split(',').map(s=>s.trim()).includes(e)?'admin':'student';
 try {
    const passwordHash = await argon2.hash(password, {
        type: argon2.argon2id
    });

    const [u] = await q(
        'INSERT INTO users(name,email,password_hash,role,branch,cgpa,backlogs) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *',
        [name.trim(), e, passwordHash, role, branch, cgpa, backlogs]
    );

    setCookie(res, sign(u));
    res.status(201).json(pub(u));

} catch(err) {
    if(err.code === '23505') {
        return res.status(409).json({
            error: 'That email already has an account.'
        });
    }
    throw err;
}}));
 
A.post('/auth/login',limiter,wrap(async(req,res)=>{
const {email,password} = req.body;

if (
    typeof email !== 'string' ||
    !email.trim() ||
    email.length > 254 ||
    typeof password !== 'string' ||
    !password ||
    password.length > 128
) {
    return bad(res,'Invalid email or password.');
}

const [u] = await q(
    'SELECT * FROM users WHERE email=$1',
    [email.toLowerCase().trim()]
);
let isValid = false;

if (u) {
    if (u.password_hash.startsWith('$2')) {
        
        isValid = await bcrypt.compare(password, u.password_hash);

        if (isValid) {
            const newHash = await argon2.hash(password, {
                type: argon2.argon2id
            });

            await q(
                'UPDATE users SET password_hash=$1 WHERE id=$2 AND password_hash=$3',
                [newHash, u.id,u.password_hash]
            );
        }
    } else if (u.password_hash.startsWith('$argon2id$')) {
        isValid = await argon2.verify(u.password_hash, password);
    }
}

if (!isValid) {
    return res.status(401).json({
        error: 'Email or password is incorrect.'
    });
}
 setCookie(res,sign(u));res.json(pub(u))}));
A.post('/auth/logout',(req,res)=>res.clearCookie('token').json({ok:true}));

A.use(auth);
A.get('/me',wrap(async(req,res)=>{const[u]=await q('SELECT * FROM users WHERE id=$1',[req.user.id]);u?res.json(pub(u)):res.status(401).json({error:'Log in to continue.'})}));
A.patch('/me',wrap(async(req,res)=>{
    const {branch,cgpa,backlogs}=req.body;

    if (!profileOk({branch,cgpa,backlogs})) {
        return bad(res,'Check branch, CGPA and backlogs.');
    }

    const [u] = await q(
        'UPDATE users SET branch=$1,cgpa=$2,backlogs=$3 WHERE id=$4 RETURNING *',
        [branch,Number(cgpa),Number(backlogs),req.user.id]
    );

    res.json(pub(u));
}));

A.get('/problems',wrap(async(req,res)=>res.json(await q('SELECT id,title,topic,difficulty,solved_on FROM problems WHERE user_id=$1 ORDER BY solved_on DESC,id DESC',[req.user.id]))));
A.post('/problems',wrap(async(req,res)=>{
    const {title,topic,difficulty,solved_on}=req.body;

    if (
        typeof title !== 'string' ||
        !title.trim() ||
        title.trim().length > 200 ||
        !TOPICS.includes(topic) ||
        !['Easy','Medium','Hard'].includes(difficulty) ||
        (solved_on !== undefined &&
         solved_on !== null &&
         (typeof solved_on !== 'string' ||
          !/^\d{4}-\d{2}-\d{2}$/.test(solved_on) ||
          !Number.isFinite(Date.parse(solved_on)) ||
          new Date(solved_on).toISOString().slice(0,10) !== solved_on))
    ) {
        return bad(res,'Invalid problem details.');
    }

    const [r] = await q(
        'INSERT INTO problems(user_id,title,topic,difficulty,solved_on) VALUES($1,$2,$3,$4,COALESCE($5,CURRENT_DATE)) RETURNING *',
        [req.user.id,title.trim(),topic,difficulty,solved_on || null]
    );

    res.status(201).json(r);
}));
A.delete('/problems/:id',wrap(async(req,res)=>{
    if (!/^[1-9]\d*$/.test(req.params.id)) {
        return bad(res,'Invalid problem ID.');
    }

    const deleted = await q(
        'DELETE FROM problems WHERE id=$1 AND user_id=$2 RETURNING id',
        [req.params.id,req.user.id]
    );

    if (!deleted.length) {
        return res.status(404).json({error:'Problem not found.'});
    }

    res.json({ok:true});
}));

A.get('/companies',wrap(async(req,res)=>{const[u]=await q('SELECT * FROM users WHERE id=$1',[req.user.id]);
 const cs=await q('SELECT * FROM companies ORDER BY drive_date');res.json(cs.map(c=>({...c,...eligibility(c,u)})))}));
const coOk=b=>
    b &&
    typeof b.name === 'string' &&
    b.name.trim().length > 0 &&
    b.name.trim().length <= 100 &&

    typeof b.role === 'string' &&
    b.role.trim().length > 0 &&
    b.role.trim().length <= 100 &&

    Number.isFinite(Number(b.package_lpa)) &&
    Number(b.package_lpa) >= 0 &&

    Number.isFinite(Number(b.min_cgpa)) &&
    Number(b.min_cgpa) >= 0 &&
    Number(b.min_cgpa) <= 10 &&

    Number.isInteger(Number(b.max_backlogs)) &&
    Number(b.max_backlogs) >= 0 &&

    Array.isArray(b.branches) &&
    b.branches.length > 0 &&
    b.branches.every(branch => BRANCHES.includes(branch)) &&

    typeof b.drive_date === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(b.drive_date) &&
    Number.isFinite(Date.parse(b.drive_date)) &&
    new Date(b.drive_date).toISOString().slice(0,10) === b.drive_date;
A.post('/companies',admin,wrap(async(req,res)=>{const b=req.body;if(!coOk(b))return bad(res,'Fill in every company field.');
 const[r]=await q('INSERT INTO companies(name,role,package_lpa,min_cgpa,max_backlogs,branches,drive_date) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *',[b.name.trim(),b.role.trim(),b.package_lpa,b.min_cgpa,b.max_backlogs,b.branches,b.drive_date]);res.status(201).json(r)}));
A.delete('/companies/:id',admin,wrap(async(req,res)=>{await q('DELETE FROM companies WHERE id=$1',[req.params.id]);res.json({ok:true})}));

A.get('/mocks',wrap(async(req,res)=>res.json(await q('SELECT * FROM mocks WHERE user_id=$1 ORDER BY scheduled_at',[req.user.id]))));
A.post('/mocks',wrap(async(req,res)=>{
    const {type,company,interviewer,scheduled_at}=req.body;

    if (
        typeof type !== 'string' ||
        !['Technical','HR','Behavioral'].includes(type) ||

        (company !== undefined &&
         company !== null &&
         (typeof company !== 'string' || company.length > 100)) ||

        typeof interviewer !== 'string' ||
        !interviewer.trim() ||
        interviewer.trim().length > 100 ||

        typeof scheduled_at !== 'string' ||
        !Number.isFinite(Date.parse(scheduled_at))
    ) {
        return bad(res,'Invalid mock interview details.');
    }

    const [r] = await q(
        'INSERT INTO mocks(user_id,type,company,interviewer,scheduled_at) VALUES($1,$2,$3,$4,$5) RETURNING *',
        [req.user.id,type,company?.trim() || null,interviewer.trim(),scheduled_at]
    );

    res.status(201).json(r);
}));
A.patch('/mocks/:id/complete',wrap(async(req,res)=>{
    const {score}=req.body;

    if (
        !/^[1-9]$|^10$/.test(String(score ?? '')) ||
        !Number.isInteger(Number(score))
    ) {
        return bad(res,'Score must be an integer from 1 to 10.');
    }

    if (!/^[1-9]\d*$/.test(req.params.id)) {
        return bad(res,'Invalid mock ID.');
    }

    const [r] = await q(
        'UPDATE mocks SET done=true,score=$1 WHERE id=$2 AND user_id=$3 RETURNING *',
        [Number(score),req.params.id,req.user.id]
    );

    r
        ? res.json(r)
        : res.status(404).json({error:'Mock not found.'});
}));
A.delete('/mocks/:id',wrap(async(req,res)=>{
    if (!/^[1-9]\d*$/.test(req.params.id)) {
        return bad(res,'Invalid mock ID.');
    }

    const deleted = await q(
        'DELETE FROM mocks WHERE id=$1 AND user_id=$2 RETURNING id',
        [req.params.id,req.user.id]
    );

    if (!deleted.length) {
        return res.status(404).json({error:'Mock not found.'});
    }

    res.json({ok:true});
}));



A.get('/interviews/students', admin, wrap(async (req, res) => {
  const students = await q(`
    SELECT id,name,email,branch,cgpa,backlogs
    FROM users WHERE role='student'
    ORDER BY name
  `);
  res.json(students);
}));

A.get('/interviews', wrap(async (req, res) => {
  if (req.user.role === 'admin') {
    const events = await q(`
      SELECT e.*,
        COALESCE(
          json_agg(json_build_object(
            'id',u.id,'name',u.name,'email',u.email,
            'assignment_id',ia.id,'status',ia.status,
            'score',ia.score,'feedback',ia.feedback
          ) ORDER BY u.name) FILTER (WHERE u.id IS NOT NULL),
          '[]'::json
        ) AS students
      FROM interview_events e
      LEFT JOIN interview_assignments ia ON ia.interview_id=e.id
      LEFT JOIN users u ON u.id=ia.student_id
      GROUP BY e.id
      ORDER BY e.scheduled_at DESC
    `);
    return res.json(events);
  }

  const events = await q(`
    SELECT e.*,ia.id AS assignment_id,ia.status,ia.score,ia.feedback
    FROM interview_assignments ia
    JOIN interview_events e ON e.id=ia.interview_id
    WHERE ia.student_id=$1
    ORDER BY e.scheduled_at
  `,[req.user.id]);

  res.json(events);
}));

A.post('/interviews', admin, wrap(async (req, res) => {
  const {
    type,company,interviewer,scheduled_at,
    duration_minutes,notes,target,studentIds
  } = req.body;

  const types = ['Coding round','Technical interview','HR interview','System design'];
  const duration = Number(duration_minutes ?? 30);

  if (
    !types.includes(type) ||
    (company != null && (typeof company !== 'string' || company.trim().length > 100)) ||
    typeof interviewer !== 'string' || !interviewer.trim() || interviewer.trim().length > 100 ||
    typeof scheduled_at !== 'string' || !Number.isFinite(Date.parse(scheduled_at)) ||
    !Number.isInteger(duration) || duration < 10 || duration > 240 ||
    (notes != null && (typeof notes !== 'string' || notes.length > 2000)) ||
    !['all','selected'].includes(target)
  ) return bad(res,'Invalid interview details.');

  let ids = [];

  if (target === 'selected') {
    if (
      !Array.isArray(studentIds) || !studentIds.length ||
      studentIds.length > 1000 ||
      studentIds.some(id => !Number.isSafeInteger(id) || id < 1) ||
      new Set(studentIds).size !== studentIds.length
    ) return bad(res,'Select at least one valid student.');

    ids = studentIds;

    const found = await q(
      'SELECT id FROM users WHERE role=$1 AND id=ANY($2::int[])',
      ['student',ids]
    );

    if (found.length !== ids.length) {
      return bad(res,'One or more selected students do not exist.');
    }
  }

  const created = await q(`
    WITH new_event AS (
      INSERT INTO interview_events
        (created_by,type,company,interviewer,scheduled_at,duration_minutes,notes)
      VALUES ($1,$2,$3,$4,$5,$6,$7)
      RETURNING id
    )
    INSERT INTO interview_assignments(interview_id,student_id)
    SELECT new_event.id,u.id
    FROM new_event
    CROSS JOIN users u
    WHERE u.role='student'
      AND ($8::boolean OR u.id=ANY($9::int[]))
    RETURNING interview_id
  `,[
    req.user.id,type,company?.trim() || null,interviewer.trim(),
    scheduled_at,duration,notes?.trim() || null,
    target === 'all',ids
  ]);

  const [event] = await q(
    'SELECT * FROM interview_events WHERE id=$1',
    [created[0]?.interview_id]
  );

  res.status(201).json({
    ...event,
    assigned_count:created.length
  });
}));

A.patch('/interviews/:id', admin, wrap(async (req, res) => {
  if (!/^[1-9]\d*$/.test(req.params.id)) {
    return bad(res,'Invalid interview ID.');
  }

  const {
    type,company,interviewer,scheduled_at,
    duration_minutes,notes
  } = req.body;

  const types = ['Coding round','Technical interview','HR interview','System design'];
  const duration = Number(duration_minutes ?? 30);

  if (
    !types.includes(type) ||
    (company != null && (typeof company !== 'string' || company.trim().length > 100)) ||
    typeof interviewer !== 'string' || !interviewer.trim() || interviewer.trim().length > 100 ||
    typeof scheduled_at !== 'string' || !Number.isFinite(Date.parse(scheduled_at)) ||
    !Number.isInteger(duration) || duration < 10 || duration > 240 ||
    (notes != null && (typeof notes !== 'string' || notes.length > 2000))
  ) return bad(res,'Invalid interview details.');

  const [event] = await q(`
    UPDATE interview_events
    SET type=$1,company=$2,interviewer=$3,scheduled_at=$4,
        duration_minutes=$5,notes=$6
    WHERE id=$7
    RETURNING *
  `,[
    type,company?.trim() || null,interviewer.trim(),
    scheduled_at,duration,notes?.trim() || null,req.params.id
  ]);

  event ? res.json(event) : res.status(404).json({error:'Interview not found.'});
}));

A.delete('/interviews/:id', admin, wrap(async (req, res) => {
  if (!/^[1-9]\d*$/.test(req.params.id)) {
    return bad(res,'Invalid interview ID.');
  }

  const deleted = await q(
    'DELETE FROM interview_events WHERE id=$1 RETURNING id',
    [req.params.id]
  );

  deleted.length
    ? res.json({ok:true})
    : res.status(404).json({error:'Interview not found.'});
}));


// ADMIN: CREATE AND PUBLISH AN ONLINE ASSESSMENT
A.post('/assessments', admin, wrap(async (req, res) => {
  const {
    title, description, starts_at, deadline_at,
    time_limit_minutes, questions, status,
    target, studentIds, topLimit
  } = req.body;

  const timeLimit = Number(time_limit_minutes);
  const allowedTypes = ['MCQ','Coding','Technical','HR'];

  if (
    typeof title !== 'string' ||
    title.trim().length < 3 ||
    title.trim().length > 150 ||
    (description != null &&
      (typeof description !== 'string' || description.length > 3000)) ||
    !['Draft','Published'].includes(status || 'Published') ||
    typeof starts_at !== 'string' ||
    !Number.isFinite(Date.parse(starts_at)) ||
    typeof deadline_at !== 'string' ||
    !Number.isFinite(Date.parse(deadline_at)) ||
    Date.parse(deadline_at) <= Date.parse(starts_at) ||
    !Number.isInteger(timeLimit) ||
    timeLimit < 1 || timeLimit > 240 ||
    !Array.isArray(questions) ||
    questions.length < 1 || questions.length > 100 ||
    !['all','selected','top'].includes(target)
  ) return bad(res,'Invalid assessment details.');

  for (const question of questions) {
    const marks = Number(question?.marks);

    if (
      !question ||
      !allowedTypes.includes(question.type) ||
      typeof question.question !== 'string' ||
      !question.question.trim() ||
      question.question.trim().length > 10000 ||
      !Number.isFinite(marks) || marks <= 0 || marks > 1000
    ) return bad(res,'Invalid question or marks.');

    if (question.type === 'MCQ') {
      if (
        !Array.isArray(question.options) ||
        question.options.length < 2 ||
        question.options.length > 6 ||
        question.options.some(o =>
          !o || typeof o.key !== 'string' ||
          !/^[A-F]$/.test(o.key) ||
          typeof o.text !== 'string' ||
          !o.text.trim() || o.text.length > 1000
        ) ||
        new Set(question.options.map(o => o.key)).size !== question.options.length ||
        typeof question.correct_option !== 'string' ||
        !question.options.some(o => o.key === question.correct_option)
      ) return bad(res,'Invalid MCQ options or correct answer.');
    } else if (
      question.options != null ||
      question.correct_option != null
    ) {
      return bad(res,'Only MCQ questions can have options and correct answers.');
    }
  }

  let ids = [];
  const limit = Number(topLimit ?? 10);

  if (target === 'selected') {
    if (
      !Array.isArray(studentIds) ||
      studentIds.length < 1 ||
      studentIds.length > 1000 ||
      studentIds.some(id => !Number.isSafeInteger(id) || id < 1) ||
      new Set(studentIds).size !== studentIds.length
    ) return bad(res,'Select at least one valid student.');

    ids = studentIds;
  }

  if (target === 'top' &&
      (!Number.isInteger(limit) || limit < 1 || limit > 1000)) {
    return bad(res,'Invalid top performer limit.');
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    if (target === 'selected') {
      const found = await client.query(
        'SELECT id FROM users WHERE role=$1 AND id=ANY($2::int[])',
        ['student',ids]
      );

      if (found.rowCount !== ids.length) {
        await client.query('ROLLBACK');
        return bad(res,'One or more selected students do not exist.');
      }
    }

    const created = await client.query(`
      INSERT INTO assessments
        (created_by,title,description,status,starts_at,deadline_at,time_limit_minutes)
      VALUES ($1,$2,$3,$4,$5,$6,$7)
      RETURNING id,title,status,starts_at,deadline_at,time_limit_minutes
    `,[
      req.user.id,title.trim(),description?.trim() || null,
      status || 'Published',starts_at,deadline_at,timeLimit
    ]);

    const assessment = created.rows[0];

    for (let i = 0; i < questions.length; i++) {
      const question = questions[i];

      await client.query(`
        INSERT INTO assessment_questions
          (assessment_id,question_order,type,question,options,correct_option,marks)
        VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7)
      `,[
        assessment.id,i + 1,question.type,question.question.trim(),
        question.type === 'MCQ' ? JSON.stringify(question.options) : null,
        question.type === 'MCQ' ? question.correct_option : null,
        Number(question.marks)
      ]);
    }

    let assigned;

    if (target === 'all') {
      assigned = await client.query(`
        INSERT INTO assessment_assignments(assessment_id,student_id)
        SELECT $1,id FROM users WHERE role='student'
        RETURNING id
      `,[assessment.id]);
    } else if (target === 'selected') {
      assigned = await client.query(`
        INSERT INTO assessment_assignments(assessment_id,student_id)
        SELECT $1,id FROM users
        WHERE role='student' AND id=ANY($2::int[])
        RETURNING id
      `,[assessment.id,ids]);
    } else {
      assigned = await client.query(`
        INSERT INTO assessment_assignments(assessment_id,student_id)
        SELECT $1,id
        FROM (
          SELECT u.id
          FROM users u
          LEFT JOIN problems p ON p.user_id=u.id
          WHERE u.role='student'
          GROUP BY u.id
          ORDER BY count(p.id) DESC,u.cgpa DESC NULLS LAST,u.id
          LIMIT $2
        ) top_students
        RETURNING id
      `,[assessment.id,limit]);
    }

    await client.query('COMMIT');

    res.status(201).json({
      ...assessment,
      question_count:questions.length,
      assigned_count:assigned.rowCount
    });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}));


// LIST ASSESSMENTS: ADMINS SEE ALL; STUDENTS SEE ASSIGNED ONLY
A.patch('/assessments/:id/publish', admin, wrap(async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id < 1) {
    return res.status(400).json({error:'Invalid assessment ID.'});
  }

  const existing = await q(`
    SELECT a.id,a.status,a.deadline_at,
      (SELECT count(*)::int FROM assessment_questions WHERE assessment_id=a.id) AS question_count,
      (SELECT count(*)::int FROM assessment_assignments WHERE assessment_id=a.id) AS assigned_count
    FROM assessments a
    WHERE a.id=$1
  `,[id]);

  if (!existing.length) {
    return res.status(404).json({error:'Assessment not found.'});
  }

  const assessment = existing[0];

  if (assessment.status !== 'Draft') {
    return res.status(409).json({error:'Only Draft assessments can be published.'});
  }

  if (new Date(assessment.deadline_at) <= new Date()) {
    return res.status(409).json({error:'The assessment deadline has already passed.'});
  }

  if (assessment.question_count < 1 || assessment.assigned_count < 1) {
    return res.status(409).json({error:'Assessment needs at least one question and one assigned student.'});
  }

  const updated = await q(`
    UPDATE assessments
    SET status='Published'
    WHERE id=$1 AND status='Draft' AND deadline_at>now()
    RETURNING id,title,status,starts_at,deadline_at
  `,[id]);

  if (!updated.length) {
    return res.status(409).json({error:'Assessment could not be published. Please refresh and try again.'});
  }

  res.json(updated[0]);
}));

A.get('/assessments', wrap(async (req, res) => {
  if (req.user.role === 'admin') {
    const assessments = await q(`
      SELECT a.*,
        count(DISTINCT aq.id)::int AS question_count,
        count(DISTINCT aa.id)::int AS assigned_count,
        count(DISTINCT aa.id) FILTER (WHERE aa.status='Submitted')::int AS submitted_count
      FROM assessments a
      LEFT JOIN assessment_questions aq ON aq.assessment_id=a.id
      LEFT JOIN assessment_assignments aa ON aa.assessment_id=a.id
      GROUP BY a.id
      ORDER BY a.created_at DESC
    `);
    return res.json(assessments);
  }

  const assessments = await q(`
    SELECT a.id,a.title,a.description,a.status,
           a.starts_at,a.deadline_at,a.time_limit_minutes,
           aa.id AS assignment_id,aa.status AS assignment_status,
           aa.started_at,aa.expires_at,aa.submitted_at,
           (SELECT count(*)::int FROM assessment_questions aq
            WHERE aq.assessment_id=a.id) AS question_count,
           (
             aa.status='Submitted' AND result.all_graded
           ) AS results_released,
           CASE WHEN aa.status='Submitted' AND result.all_graded
             THEN aa.auto_score ELSE NULL END AS auto_score,
           CASE WHEN aa.status='Submitted' AND result.all_graded
             THEN aa.manual_score ELSE NULL END AS manual_score,
           CASE WHEN aa.status='Submitted' AND result.all_graded
             THEN aa.auto_score + aa.manual_score ELSE NULL END AS total_score,
           CASE WHEN aa.status='Submitted' AND result.all_graded
             THEN result.total_marks ELSE NULL END AS total_marks,
           CASE WHEN aa.status='Submitted' AND result.all_graded
             THEN result.grading_feedback ELSE NULL END AS grading_feedback
    FROM assessment_assignments aa
    JOIN assessments a ON a.id=aa.assessment_id
    LEFT JOIN LATERAL (
      SELECT
        COALESCE(bool_and(q.type='MCQ' OR ans.marks_awarded IS NOT NULL),true) AS all_graded,
        COALESCE(sum(q.marks),0) AS total_marks,
        COALESCE(
          json_agg(json_build_object(
            'question_order',q.question_order,
            'marks_awarded',ans.marks_awarded,
            'maximum_marks',q.marks,
            'feedback',ans.feedback
          ) ORDER BY q.question_order)
          FILTER (WHERE q.type <> 'MCQ'),
          '[]'::json
        ) AS grading_feedback
      FROM assessment_questions q
      LEFT JOIN assessment_answers ans
        ON ans.question_id=q.id AND ans.assignment_id=aa.id
      WHERE q.assessment_id=a.id
    ) result ON true
    WHERE aa.student_id=$1 AND a.status='Published'
    ORDER BY a.starts_at
  `,[req.user.id]);

  res.json(assessments);
}));


// STUDENT: START OR RESUME AN ASSIGNED ASSESSMENT
A.post('/assessments/:id/start', wrap(async (req, res) => {
  if (!/^[1-9]\d*$/.test(req.params.id)) {
    return bad(res,'Invalid assessment ID.');
  }

  if (req.user.role !== 'student') {
    return res.status(403).json({error:'Students only.'});
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const result = await client.query(`
      SELECT
        aa.id AS assignment_id,
        aa.status AS assignment_status,
        aa.started_at,
        aa.expires_at,
        a.id AS assessment_id,
        a.title,
        a.description,
        a.status AS assessment_status,
        a.starts_at,
        a.deadline_at,
        a.time_limit_minutes,
        now() AS current_time
      FROM assessment_assignments aa
      JOIN assessments a ON a.id=aa.assessment_id
      WHERE a.id=$1 AND aa.student_id=$2
      FOR UPDATE OF aa
    `,[req.params.id,req.user.id]);

    if (!result.rowCount) {
      await client.query('ROLLBACK');
      return res.status(404).json({error:'Assigned assessment not found.'});
    }

    const attempt = result.rows[0];

    if (attempt.assessment_status !== 'Published') {
      await client.query('ROLLBACK');
      return bad(res,'This assessment is not published.');
    }

    if (new Date(attempt.starts_at) > new Date(attempt.current_time)) {
      await client.query('ROLLBACK');
      return bad(res,'This assessment has not started yet.');
    }

    if (new Date(attempt.deadline_at) <= new Date(attempt.current_time)) {
      await client.query(`
        UPDATE assessment_assignments
        SET status='Expired'
        WHERE id=$1 AND status IN ('Assigned','In Progress')
      `,[attempt.assignment_id]);

      await client.query('COMMIT');
      return bad(res,'The assessment deadline has passed.');
    }

    if (attempt.assignment_status === 'Submitted') {
      await client.query('ROLLBACK');
      return bad(res,'This assessment has already been submitted.');
    }

    if (attempt.assignment_status === 'Expired') {
      await client.query('ROLLBACK');
      return bad(res,'This assessment attempt has expired.');
    }

    if (attempt.assignment_status === 'Assigned') {
      await client.query(`
        UPDATE assessment_assignments
        SET status='In Progress',
            started_at=now(),
            expires_at=LEAST(
              now() + ($2 * interval '1 minute'),
              $3::timestamptz
            )
        WHERE id=$1
      `,[
        attempt.assignment_id,
        attempt.time_limit_minutes,
        attempt.deadline_at
      ]);
    } else if (
      !attempt.expires_at ||
      new Date(attempt.expires_at) <= new Date(attempt.current_time)
    ) {
      await client.query(`
        UPDATE assessment_assignments
        SET status='Expired'
        WHERE id=$1
      `,[attempt.assignment_id]);

      await client.query('COMMIT');
      return bad(res,'Your assessment time has expired.');
    }

    const questions = await client.query(`
      SELECT id,question_order,type,question,options,marks
      FROM assessment_questions
      WHERE assessment_id=$1
      ORDER BY question_order
    `,[attempt.assessment_id]);

    await client.query('COMMIT');

    const [updated] = await q(`
      SELECT started_at,expires_at
      FROM assessment_assignments
      WHERE id=$1
    `,[attempt.assignment_id]);

    res.json({
      assessment:{
        id:attempt.assessment_id,
        title:attempt.title,
        description:attempt.description,
        time_limit_minutes:attempt.time_limit_minutes,
        deadline_at:attempt.deadline_at
      },
      assignment:{
        id:attempt.assignment_id,
        status:'In Progress',
        started_at:updated.started_at,
        expires_at:updated.expires_at
      },
      questions:questions.rows
    });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}));


// STUDENT: SUBMIT ASSESSMENT AND AUTO-GRADE MCQS
A.post('/assessments/:id/submit', wrap(async (req, res) => {
  if (!/^[1-9]\d*$/.test(req.params.id)) {
    return bad(res,'Invalid assessment ID.');
  }

  if (req.user.role !== 'student') {
    return res.status(403).json({error:'Students only.'});
  }

  const {answers} = req.body;

  if (
    !Array.isArray(answers) ||
    answers.length > 100 ||
    answers.some(a =>
      !a ||
      !Number.isSafeInteger(a.question_id) ||
      a.question_id < 1 ||
      typeof a.answer !== 'string' ||
      a.answer.length > 20000
    ) ||
    new Set(answers.map(a => a.question_id)).size !== answers.length
  ) return bad(res,'Invalid submitted answers.');

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const result = await client.query(`
      SELECT aa.id AS assignment_id,
             aa.status AS assignment_status,
             aa.expires_at,
             a.id AS assessment_id,
             a.status AS assessment_status,
             a.deadline_at,
             now() AS current_time
      FROM assessment_assignments aa
      JOIN assessments a ON a.id=aa.assessment_id
      WHERE a.id=$1 AND aa.student_id=$2
      FOR UPDATE OF aa
    `,[req.params.id,req.user.id]);

    if (!result.rowCount) {
      await client.query('ROLLBACK');
      return res.status(404).json({error:'Assigned assessment not found.'});
    }

    const attempt = result.rows[0];

    if (attempt.assessment_status !== 'Published') {
      await client.query('ROLLBACK');
      return bad(res,'This assessment is no longer accepting submissions.');
    }

    if (attempt.assignment_status !== 'In Progress') {
      await client.query('ROLLBACK');
      return bad(res,'This assessment is not accepting submissions.');
    }

    if (
      !attempt.expires_at ||
      new Date(attempt.expires_at) <= new Date(attempt.current_time) ||
      new Date(attempt.deadline_at) <= new Date(attempt.current_time)
    ) {
      await client.query(`
        UPDATE assessment_assignments
        SET status='Expired'
        WHERE id=$1
      `,[attempt.assignment_id]);

      await client.query('COMMIT');
      return bad(res,'Your assessment time has expired.');
    }

    const questionResult = await client.query(`
      SELECT id,type,options,correct_option,marks
      FROM assessment_questions
      WHERE assessment_id=$1
      ORDER BY question_order
    `,[attempt.assessment_id]);

    const questionMap = new Map(
      questionResult.rows.map(q => [q.id,q])
    );

    for (const answer of answers) {
      const question = questionMap.get(answer.question_id);

      if (!question) {
        await client.query('ROLLBACK');
        return bad(res,'An answer refers to an invalid question.');
      }

      if (
        question.type === 'MCQ' &&
        answer.answer !== '' &&
        !question.options.some(o => o.key === answer.answer)
      ) {
        await client.query('ROLLBACK');
        return bad(res,'An MCQ answer contains an invalid option.');
      }
    }

    let autoScore = 0;

    for (const question of questionResult.rows) {
      const submitted = answers.find(
        a => a.question_id === question.id
      );

      const answer = submitted?.answer ?? null;
      let awarded = null;

      if (question.type === 'MCQ') {
        awarded = answer === question.correct_option
          ? Number(question.marks)
          : 0;

        autoScore += awarded;
      }

      await client.query(`
        INSERT INTO assessment_answers
          (assignment_id,question_id,answer,marks_awarded)
        VALUES ($1,$2,$3,$4)
      `,[
        attempt.assignment_id,
        question.id,
        answer,
        awarded
      ]);
    }

    const manualPending = questionResult.rows.filter(
      q => q.type !== 'MCQ'
    ).length;

    await client.query(`
      UPDATE assessment_assignments
      SET status='Submitted',
          submitted_at=now(),
          auto_score=$2
      WHERE id=$1
    `,[attempt.assignment_id,autoScore]);

    await client.query('COMMIT');

    res.json({
      ok:true,
      message:'Assessment submitted successfully.',
      auto_score:autoScore,
      manual_questions_pending:manualPending,
      total_questions:questionResult.rowCount
    });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}));


// ADMIN: VIEW ASSESSMENT RESULTS AND STUDENT ANSWERS
A.get('/assessments/:id/results', admin, wrap(async (req, res) => {
  if (!/^[1-9]\d*$/.test(req.params.id)) {
    return bad(res,'Invalid assessment ID.');
  }

  const [assessment] = await q(`
    SELECT id,title,description,status,starts_at,deadline_at,
           time_limit_minutes,created_at
    FROM assessments WHERE id=$1
  `,[req.params.id]);

  if (!assessment) {
    return res.status(404).json({error:'Assessment not found.'});
  }

  const students = await q(`
    SELECT aa.id AS assignment_id,aa.student_id,
           u.name,u.email,u.branch,u.cgpa,
           aa.status,aa.started_at,aa.expires_at,aa.submitted_at,
           aa.auto_score,aa.manual_score,aa.feedback
    FROM assessment_assignments aa
    JOIN users u ON u.id=aa.student_id
    WHERE aa.assessment_id=$1
    ORDER BY u.name
  `,[req.params.id]);

  const answers = await q(`
    SELECT ans.id AS answer_id,ans.assignment_id,
           ans.question_id,ans.answer,
           ans.marks_awarded,ans.feedback,ans.evaluated_at,
           aq.question_order,aq.type,aq.question,aq.options,
           aq.correct_option,aq.marks AS maximum_marks
    FROM assessment_answers ans
    JOIN assessment_questions aq ON aq.id=ans.question_id
    JOIN assessment_assignments aa ON aa.id=ans.assignment_id
    WHERE aa.assessment_id=$1
    ORDER BY ans.assignment_id,aq.question_order
  `,[req.params.id]);

  res.json({assessment,students,answers});
}));

// ADMIN: MANUALLY GRADE CODING, TECHNICAL AND HR ANSWERS
A.patch('/assessments/:id/answers/:answerId/grade', admin, wrap(async (req, res) => {
  if (
    !/^[1-9]\d*$/.test(req.params.id) ||
    !/^[1-9]\d*$/.test(req.params.answerId)
  ) return bad(res,'Invalid assessment or answer ID.');

  const marks = Number(req.body.marks_awarded);
  const feedback = req.body.feedback ?? null;

  if (
    !Number.isFinite(marks) || marks < 0 ||
    (feedback !== null &&
      (typeof feedback !== 'string' || feedback.length > 2000))
  ) return bad(res,'Invalid marks or feedback.');

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const result = await client.query(`
      SELECT ans.id,ans.assignment_id,aq.type,aq.marks,
             aa.status AS assignment_status
      FROM assessment_answers ans
      JOIN assessment_questions aq ON aq.id=ans.question_id
      JOIN assessment_assignments aa ON aa.id=ans.assignment_id
      WHERE aa.assessment_id=$1 AND ans.id=$2
      FOR UPDATE OF ans,aa
    `,[req.params.id,req.params.answerId]);

    if (!result.rowCount) {
      await client.query('ROLLBACK');
      return res.status(404).json({error:'Assessment answer not found.'});
    }

    const answer = result.rows[0];

    if (answer.assignment_status !== 'Submitted') {
      await client.query('ROLLBACK');
      return bad(res,'Only submitted answers can be graded.');
    }

    if (answer.type === 'MCQ') {
      await client.query('ROLLBACK');
      return bad(res,'MCQ answers are graded automatically.');
    }

    if (marks > Number(answer.marks)) {
      await client.query('ROLLBACK');
      return bad(res,'Awarded marks cannot exceed maximum marks.');
    }

    await client.query(`
      UPDATE assessment_answers
      SET marks_awarded=$1,feedback=$2,evaluated_at=now()
      WHERE id=$3
    `,[marks,feedback?.trim() || null,req.params.answerId]);

    const [score] = (await client.query(`
      SELECT COALESCE(sum(ans.marks_awarded),0)::numeric AS manual_score
      FROM assessment_answers ans
      JOIN assessment_questions aq ON aq.id=ans.question_id
      WHERE ans.assignment_id=$1 AND aq.type<>'MCQ'
    `,[answer.assignment_id])).rows;

    await client.query(`
      UPDATE assessment_assignments
      SET manual_score=$1
      WHERE id=$2
    `,[score.manual_score,answer.assignment_id]);

    await client.query('COMMIT');

    res.json({
      ok:true,
      answer_id:Number(req.params.answerId),
      marks_awarded:marks,
      manual_score:score.manual_score
    });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}));

A.get('/analytics/me',wrap(async(req,res)=>{const id=req.user.id;
 const[t]=await q('SELECT count(*)::int total, count(*) FILTER(WHERE difficulty=\'Hard\')::int hard FROM problems WHERE user_id=$1',[id]);
 const topics=await q('SELECT topic,count(*)::int n FROM problems WHERE user_id=$1 GROUP BY topic',[id]);
 const week=await q('SELECT d::date AS day,(SELECT count(*)::int FROM problems WHERE user_id=$1 AND solved_on=d::date) n FROM generate_series(CURRENT_DATE-6,CURRENT_DATE,\'1 day\') d',[id]);
 const[m]=await q('SELECT count(*) FILTER(WHERE done)::int done, round(avg(score),1) avg_score FROM mocks WHERE user_id=$1',[id]);
 res.json({...t,topics,week,mocks:m})}));
A.get('/analytics/student/:id', admin, wrap(async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id < 1) {
    return bad(res, 'Invalid student ID.');
  }

  const [student] = await q(
    'SELECT id,name,email,branch,cgpa,backlogs,created_at FROM users WHERE id=$1 AND role=$2',
    [id, 'student']
  );

  if (!student) {
    return res.status(404).json({error:'Student not found.'});
  }

  const [summary] = await q(`
    SELECT
      count(*)::int total,
      count(*) FILTER (WHERE difficulty='Easy')::int easy,
      count(*) FILTER (WHERE difficulty='Medium')::int medium,
      count(*) FILTER (WHERE difficulty='Hard')::int hard
    FROM problems WHERE user_id=$1
  `, [id]);

  const topics = await q(
    'SELECT topic,count(*)::int total FROM problems WHERE user_id=$1 GROUP BY topic ORDER BY total DESC,topic',
    [id]
  );

  const week = await q(`
    SELECT d::date AS day,
      (SELECT count(*)::int FROM problems
       WHERE user_id=$1 AND solved_on=d::date) total
    FROM generate_series(CURRENT_DATE-29,CURRENT_DATE,'1 day') d
  `, [id]);

  const problems = await q(`
    SELECT id,title,topic,difficulty,solved_on,source
    FROM problems WHERE user_id=$1
    ORDER BY solved_on DESC,id DESC
  `, [id]);

  res.json({
    student:{...student,cgpa:+student.cgpa},
    summary,
    topics,
    week,
    problems
  });
}));

A.get('/analytics/batch', admin, wrap(async (req, res) => {
  const [s] = await q('SELECT count(*)::int students, round(avg(cgpa),2) avg_cgpa FROM users WHERE role=\'student\'');
  const perCompany = await q('SELECT c.name,count(u.id)::int eligible FROM companies c LEFT JOIN users u ON u.role=\'student\' AND u.cgpa>=c.min_cgpa AND u.backlogs<=c.max_backlogs AND u.branch=ANY(c.branches) GROUP BY c.id ORDER BY c.drive_date');
  const leaders = await q('SELECT u.name,count(p.id)::int solved FROM users u LEFT JOIN problems p ON p.user_id=u.id WHERE u.role=\'student\' GROUP BY u.id ORDER BY solved DESC LIMIT 10');
  const students = await q(`
    SELECT u.id,u.name,u.email,u.branch,u.cgpa,u.backlogs,
           count(p.id)::int solved
    FROM users u
    LEFT JOIN problems p ON p.user_id=u.id
    WHERE u.role='student'
    GROUP BY u.id
    ORDER BY u.name
  `);
  const solvedQuestions = await q('SELECT p.title,p.topic,p.difficulty,count(DISTINCT p.user_id)::int solved_count,array_agg(DISTINCT u.name ORDER BY u.name) students FROM problems p JOIN users u ON u.id=p.user_id WHERE u.role=\'student\' GROUP BY p.title,p.topic,p.difficulty ORDER BY solved_count DESC,p.title ASC');
  res.json({ ...s, perCompany, leaders, students, solvedQuestions });
}));

A.use(connect);
app.use('/api',(req,res)=>res.status(404).json({error:'Not found'}));
app.use((err,req,res,next)=>{console.error(err);res.status(500).json({error:'Something went wrong. Try again.'})});
app.listen(process.env.PORT||3000,()=>console.log('PlaceReady running'));startAutoSync();

