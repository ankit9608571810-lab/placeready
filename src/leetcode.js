import {q} from './db.js';
// Uses LeetCode's unofficial public GraphQL endpoint. It is undocumented and may change or rate-limit.
async function gql(query,variables){
 const r=await fetch('https://leetcode.com/graphql',{method:'POST',headers:{'content-type':'application/json',referer:'https://leetcode.com'},body:JSON.stringify({query,variables}),signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw new Error('LeetCode returned '+r.status);
 const j=await r.json();if(j.errors)throw new Error(j.errors[0].message);return j.data}
const MAP=[[/dynamic programming/i,'DP'],[/graph|union find|topological/i,'Graphs'],[/tree/i,'Trees'],[/recursion|backtracking/i,'Recursion'],[/string/i,'Strings'],[/array|two pointers|sliding window|binary search|hash/i,'Arrays'],[/database/i,'SQL']];
export const toTopic=tags=>{for(const[re,t]of MAP)if(tags.some(x=>re.test(x)))return t;return'Other'};
export async function syncUser(userId,username){
 const d=await gql('query($u:String!,$l:Int){recentAcSubmissionList(username:$u,limit:$l){title titleSlug timestamp}}',{u:username,l:20});
 const seen=new Set();let added=0;
 for(const s of d.recentAcSubmissionList||[]){
  if(seen.has(s.titleSlug))continue;seen.add(s.titleSlug);
  const[ex]=await q('SELECT 1 FROM problems WHERE user_id=$1 AND slug=$2',[userId,s.titleSlug]);if(ex)continue;
  const info=(await gql('query($s:String!){question(titleSlug:$s){difficulty topicTags{name}}}',{s:s.titleSlug})).question;
  if(!info)continue;
  const r=await q(`INSERT INTO problems(user_id,title,topic,difficulty,solved_on,slug,source) VALUES($1,$2,$3,$4,to_timestamp($5)::date,$6,'leetcode') ON CONFLICT DO NOTHING RETURNING id`,
   [userId,s.title,toTopic(info.topicTags.map(t=>t.name)),info.difficulty,+s.timestamp,s.titleSlug]);
  added+=r.length}
 return added}
// LeetCode only exposes the 20 most recent accepted submissions, so poll regularly to avoid missing any.
export function startAutoSync(){
 setInterval(async()=>{
  const users=await q('SELECT id,leetcode_username FROM users WHERE leetcode_username IS NOT NULL').catch(()=>[]);
  for(const u of users){try{await syncUser(u.id,u.leetcode_username)}catch(e){console.error('sync',u.id,e.message)}await new Promise(r=>setTimeout(r,2000))}
 },60*60*1000)}
