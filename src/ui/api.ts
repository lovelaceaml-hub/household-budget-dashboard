let csrf='';
async function readBody(response:Response):Promise<any>{const text=await response.text();if(!text)return {};try{return JSON.parse(text);}catch{return {error:response.ok?'The local service sent an unreadable response.':'The local request could not be completed.'};}}
/** Mutations carry the per-session CSRF token. Error bodies that are not JSON become a readable message. */
export async function request<T=any>(path:string,method='GET',body?:unknown):Promise<T>{
  if(method!=='GET'&&!csrf)csrf=(await request<{csrf:string}>('/api/session')).csrf;
  const response=await fetch(path,{method,headers:method==='GET'?{}:{'Content-Type':'application/json','X-Budget-CSRF':csrf},...(body===undefined?{}:{body:JSON.stringify(body)})});
  const data=await readBody(response);
  if(!response.ok)throw new Error(data.error??'The local request could not be completed.');
  return data;
}
