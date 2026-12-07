import express from 'express';import {q} from './db.js';import {wrap,bad,admin,TOPICS} from './util.js';import {syncUser} from './leetcode.js';
export const R=express.Router();
R.patch('/me/leetcode',wrap(async(req,res)=>{const username = req.body.username;

if (
    typeof username !== 'string' ||
    !/^[A-Za-z0-9_-]{1,40}$/.test(username.trim())
) {
    return bad(res,'Enter a valid LeetCode username.');
}

const u = username.trim();
 await q('UPDATE users SET leetcode_username=$1 WHERE id=$2',[u,req.user.id]);res.json({leetcode_username:u})}));
R.post('/leetcode/sync',wrap(async(req,res)=>{
 const[u]=await q('SELECT leetcode_username FROM users WHERE id=$1',[req.user.id]);
 if(!u?.leetcode_username)return bad(res,'Add your LeetCode username first.');
 try{res.json({added:await syncUser(req.user.id,u.leetcode_username)})}
 catch(e){res.status(502).json({error:'Could not reach LeetCode or find that profile. Check the username and that your profile is public, then retry.'})}}));
// What a company asks (admin-managed)
R.get('/companies/:id/problems',wrap(async(req,res)=>res.json(await q('SELECT * FROM company_problems WHERE company_id=$1 ORDER BY frequency DESC,title',[req.params.id]))));
R.post('/companies/:id/problems',admin,wrap(async(req,res)=>{
    if (!/^[1-9]\d*$/.test(req.params.id)) {
        return bad(res,'Invalid company ID.');
    }

    const items = Array.isArray(req.body) ? req.body : [req.body];

    if (items.length === 0 || items.length > 100) {
        return bad(res,'Submit between 1 and 100 problems.');
    }

    for (const p of items) {
        if (
            !p ||
            typeof p.slug !== 'string' ||
            !/^[a-z0-9-]{1,150}$/.test(p.slug) ||

            typeof p.title !== 'string' ||
            !p.title.trim() ||
            p.title.trim().length > 200 ||

            typeof p.topic !== 'string' ||
            !TOPICS.includes(p.topic) ||

            !['Easy','Medium','Hard'].includes(p.difficulty) ||

            (p.frequency !== undefined &&
             (!Number.isInteger(Number(p.frequency)) ||
              Number(p.frequency) < 1 ||
              Number(p.frequency) > 100000))
        ) {
            return bad(res,'Invalid company problem details.');
        }
    }

    for (const p of items) {
        await q(
            `INSERT INTO company_problems
            (company_id,slug,title,topic,difficulty,frequency)
            VALUES($1,$2,$3,$4,$5,$6)
            ON CONFLICT(company_id,slug)
            DO UPDATE SET
            title=EXCLUDED.title,
            topic=EXCLUDED.topic,
            difficulty=EXCLUDED.difficulty,
            frequency=EXCLUDED.frequency`,
            [
                req.params.id,
                p.slug,
                p.title.trim(),
                p.topic,
                p.difficulty,
                p.frequency === undefined ? 1 : Number(p.frequency)
            ]
        );
    }

    res.status(201).json({saved:items.length});
}));
R.delete('/companies/:id/problems/:slug',admin,wrap(async(req,res)=>{await q('DELETE FROM company_problems WHERE company_id=$1 AND slug=$2',[req.params.id,req.params.slug]);res.json({ok:true})}));
// Your readiness for one company: asked problems vs solved
async function readiness(userId,companyId){
 return q(`SELECT cp.slug,cp.title,cp.topic,cp.difficulty,cp.frequency,(p.id IS NOT NULL) AS solved
  FROM company_problems cp LEFT JOIN problems p ON p.user_id=$1 AND p.slug=cp.slug WHERE cp.company_id=$2 ORDER BY cp.frequency DESC,cp.title`,[userId,companyId])}
R.get('/companies/:id/readiness',wrap(async(req,res)=>{
 const rows=await readiness(req.user.id,req.params.id),w=rows.reduce((a,r)=>a+r.frequency,0),sw=rows.filter(r=>r.solved).reduce((a,r)=>a+r.frequency,0);
 const topics={};for(const r of rows){const t=topics[r.topic]??={asked:0,solved:0};t.asked++;if(r.solved)t.solved++}
 res.json({coverage_pct:w?Math.round(sw/w*100):null,solved:rows.filter(r=>r.solved).length,asked:rows.length,topics,
  next_up:rows.filter(r=>!r.solved).slice(0,5),problems:rows})}));
R.get('/readiness',wrap(async(req,res)=>res.json(await q(`
 SELECT c.id,c.name,c.drive_date,count(cp.id)::int asked,count(p.id)::int solved,
  CASE WHEN count(cp.id)=0 THEN NULL ELSE round(100.0*coalesce(sum(cp.frequency) FILTER(WHERE p.id IS NOT NULL),0)/sum(cp.frequency)) END AS coverage_pct
 FROM companies c LEFT JOIN company_problems cp ON cp.company_id=c.id LEFT JOIN problems p ON p.user_id=$1 AND p.slug=cp.slug
 GROUP BY c.id ORDER BY c.drive_date`,[req.user.id]))));
