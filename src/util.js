import jwt from 'jsonwebtoken';
export const wrap=f=>(req,res,next)=>f(req,res,next).catch(next);
export const bad=(res,msg)=>res.status(400).json({error:msg});
export const auth=(req,res,next)=>{
 try{req.user=jwt.verify(req.cookies.token,process.env.JWT_SECRET);next()}
 catch{res.status(401).json({error:'Log in to continue.'})}};
export const admin=(req,res,next)=>req.user.role==='admin'?next():res.status(403).json({error:'Admins only.'});
export const sign=u=>jwt.sign({id:u.id,role:u.role},process.env.JWT_SECRET,{expiresIn:'7d'});
export const setCookie=(res,t)=>res.cookie('token',t,{httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',maxAge:7*864e5});
export const BRANCHES=['CSE','IT','ECE','EEE','MECH'],TOPICS=['Arrays','Strings','Trees','Graphs','DP','Recursion','SQL'];
export function eligibility(c,u){const why=[];
 if(+u.cgpa<+c.min_cgpa)why.push(`CGPA ${u.cgpa} is below the ${c.min_cgpa} minimum`);
 if(u.backlogs>c.max_backlogs)why.push(`${u.backlogs} active backlogs; limit is ${c.max_backlogs}`);
 if(!c.branches.includes(u.branch))why.push(`${u.branch} is not an eligible branch`);
 return{eligible:!why.length,reasons:why}}
