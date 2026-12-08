import 'dotenv/config';import express from 'express';import helmet from 'helmet';import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';import bcrypt from 'bcryptjs';
import argon2 from 'argon2';
import {q} from './db.js';import {R as connect} from './connect.js';import {startAutoSync} from './leetcode.js';import {wrap,bad,auth,admin,sign,setCookie,BRANCHES,TOPICS,eligibility} from './util.js';
if(!process.env.JWT_SECRET||process.env.JWT_SECRET.length<24)throw new Error('Set JWT_SECRET (24+ chars) in .env');
const app=express();app.set('trust proxy',1);app.use(helmet(),express.json({limit:'50kb'}),cookieParser(),express.static('public'));
// CSRF defence: cookies are SameSite=Lax and state-changing requests must be JSON.
app.use('/api',(req,res,next)=>req.method!=='GET'&&req.method!=='DELETE'&&!req.is('json')?bad(res,'JSON required'):next());
const limiter=rateLimit({windowMs:15*60*1000,limit:20,standardHeaders:true});
const A=express.Router();app.use('/api',A);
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
    !/^\S+@\S+\.\S+$/.test(email) ||
    email.length > 254 ||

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

