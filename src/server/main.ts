import {spawn}from 'node:child_process';import {homedir}from 'node:os';import {join}from 'node:path';import {mkdirSync,chmodSync}from 'node:fs';import {BudgetDatabase}from './database.js';import {createApplication}from './application.js';
process.umask(0o077);
const runtime=join(homedir(),'Library','Application Support','Household Budget Dashboard');mkdirSync(runtime,{recursive:true,mode:0o700});chmodSync(runtime,0o700);
const database=new BudgetDatabase(join(runtime,'budget.sqlite'));
const server=createApplication(database,runtime);
server.on('error',(error:NodeJS.ErrnoException)=>{console.error(error.code==='EADDRINUSE'?'Port 4317 is occupied. Close the other service or reopen the existing budget app.':'The local budget service could not start.');database.close();process.exitCode=1;});
server.listen(4317,'127.0.0.1',()=>{console.log('Private budget ready at http://127.0.0.1:4317');if(process.env.BUDGET_OPEN_BROWSER==='1')spawn('/usr/bin/open',['http://127.0.0.1:4317'],{stdio:'ignore'}).unref();});
for(const signal of ['SIGINT','SIGTERM']as const)process.on(signal,()=>server.close(()=>{database.close();process.exit(0);}));
