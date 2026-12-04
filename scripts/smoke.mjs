import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const origin = process.env.SMOKE_ORIGIN ?? "http://localhost:8080";
const api = "/api/v1";
const password = randomUUID();

async function call(path, { method = "GET", cookie, data, raw, expected = 200 } = {}) {
  const headers = { Origin: origin };
  if (cookie) headers.Cookie = cookie;
  if (data !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(origin + path, {
    method, headers, body: raw ?? (data === undefined ? undefined : JSON.stringify(data)),
  });
  assert.equal(response.status, expected, method + " " + path.split("/feed/")[0]);
  return response;
}

async function account() {
  const data = { email: randomUUID() + "@example.test", password };
  await call(api + "/auth/register", { method: "POST", data, expected: 201 });
  const response = await call(api + "/auth/login", { method: "POST", data });
  return response.headers.get("set-cookie").split(";")[0];
}

const home = await fetch(origin);
assert.equal(home.status, 200);
assert.match(await home.text(), /个人空间/);
const cookie = await account();
const other = await account();
const date = new Date().toISOString().slice(0, 10);
const end = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
const response = await call(api + "/records", {method:"POST", cookie, expected:201, data:{
  title:"私密训练", kind:"event", date, body:"私人备注", version:0,
  properties:{allDay:"是", start:date, end, repeat:"每周", shared:"是"},
}});
const entry = await response.json();
const handle = "smoke-" + randomUUID().slice(0, 12);
const profile = {handle, displayName:"验证用户", bio:"测试简介", location:"", discoverable:false};
const people = api + "/people?q=" + handle;
const space = api + "/spaces/" + handle;
await call(api + "/profile", {method:"PUT",cookie,data:profile});
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+nm3sAAAAASUVORK5CYII=","base64");
for (const kind of ["climb_session","climb_plan","climb_route","climb_attempt"]) {
  const item = await (await call(api + "/records",{method:"POST",cookie,expected:201,data:{
    kind,title:"攀岩附件验证",body:"",date,properties:{discipline:"抱石",grade:"V3"},version:0,
  }})).json();
  const data = new FormData();
  data.set("file",new Blob([png]),"线路图.png");
  const uploadPath = api + "/climbing/records/" + item.id + "/attachments";
  await call(uploadPath,{method:"POST",cookie:other,raw:data,expected:404});
  const attachment = await (await call(uploadPath,{method:"POST",cookie,raw:data,expected:201})).json();
  const attachmentPath = api + "/climbing/attachments/" + attachment.id;
  await call(attachmentPath,{cookie:other,expected:404});
  const picture = await call(attachmentPath + "?preview=1",{cookie});
  assert.match(picture.headers.get("content-disposition"),/^inline/);
  assert.deepEqual(Buffer.from(await picture.arrayBuffer()),png);
  const entries = await (await call(api + "/records?kind=" + kind,{cookie})).json();
  assert.deepEqual(entries.find(entry=>entry.id===item.id).climbAttachments,[attachment]);
  await call(attachmentPath,{method:"DELETE",cookie,expected:204});
  await call(attachmentPath,{cookie,expected:404});
}
const ownImages = api + "/profile/images";
await call(ownImages + "/cover", {method:"PUT",cookie,raw:"invalid file",expected:415});
await call(ownImages + "/avatar", {method:"PUT",cookie,raw:new Blob([png]),expected:204});
await call(ownImages + "/cover", {method:"PUT",cookie,raw:new Blob([png]),expected:204});
assert.deepEqual(await (await call(ownImages,{cookie})).json(),{avatar:true,cover:true});
await call(ownImages + "/avatar",{cookie:other,expected:404});
await call(space + "/images/cover",{expected:404});
await call(api + "/profile", {method:"PUT",cookie:other,data:{...profile,displayName:"尝试覆盖"},expected:409});
assert.deepEqual(await (await call(people,{cookie:other})).json(),[]);
await call(space,{expected:404});
await call(api + "/profile",{method:"PUT",cookie,data:{...profile,discoverable:true}});
const cover = await call(space + "/images/cover");
assert.equal(cover.headers.get("content-type"),"image/png");
assert.deepEqual(Buffer.from(await cover.arrayBuffer()),png);
assert.deepEqual((await (await call(space)).json()).images,{avatar:true,cover:true});
assert.deepEqual(await (await call(people,{cookie:other})).json(),[{...profile,discoverable:true}]);
assert.deepEqual((await (await call(space)).json()).records,[]);
const task = await (await call(api + "/records", {method:"POST",cookie,expected:201,data:{
  kind:"task",title:"加入日程测试",body:"",date:"",properties:{},version:0,
}})).json();
const schedulePath = api + "/tasks/" + task.id + "/schedule";
await call(schedulePath,{method:"POST",cookie:other,data:{today:date},expected:404});
const scheduled = await (await call(schedulePath,{method:"POST",cookie,data:{today:date},expected:201})).json();
assert.deepEqual(await (await call(schedulePath,{method:"POST",cookie,data:{today:end}})).json(),scheduled);
const storedEvents = await (await call(api + "/records?kind=event",{cookie})).json();
const taskEvents = storedEvents.filter(record => record.properties.task === task.id);
assert.equal(taskEvents.length,1);
assert.equal(taskEvents[0].id,scheduled.id);
assert.equal(taskEvents[0].date,date);
assert.equal(taskEvents[0].properties.end,end);
assert.equal(taskEvents[0].properties.shared,"否");
const published = await (await call(api + "/records/" + entry.id,{method:"PUT",cookie,data:{...entry,properties:{...entry.properties,visibility:"public"}}})).json();
assert.deepEqual((await (await call(space)).json()).records,[{kind:entry.kind,title:entry.title,date:entry.date,body:entry.body}]);
await call(api + "/profile",{method:"PUT",cookie,data:profile});
await call(space,{expected:404});
await call(space + "/images/avatar",{expected:404});
await call(api + "/profile",{method:"PUT",cookie,data:{...profile,discoverable:true}});
await call(ownImages + "/cover",{method:"DELETE",cookie,expected:204});
await call(space + "/images/cover",{expected:404});
assert.deepEqual(await (await call(api + "/records", {cookie:other})).json(), []);
await call(api + "/records/" + entry.id, {method:"DELETE",cookie:other,expected:409});
const files = new FormData();
files.set("file",new Blob([Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+nm3sAAAAASUVORK5CYII=","base64")]),"pixel.png");
const attachment = await (await call(api + "/records/" + entry.id + "/attachments", {method:"POST", cookie, raw:files, expected:201})).json();
await call(api + "/attachments/" + attachment.id, {cookie});
await call(api + "/attachments/" + attachment.id, {cookie:other,expected:404});
const subscription = await (await call(api + "/calendar/subscription", {method:"POST", cookie,data:{includeTitles:false},expected:201})).json();
const calendar = await (await call(subscription.path)).text();
assert.match(calendar,/SUMMARY:Busy/);
assert.match(calendar,/RRULE:FREQ=WEEKLY/);
assert.doesNotMatch(calendar,/私密训练|私人备注/);
const rotated = await (await call(api + "/calendar/subscription", {method:"POST", cookie,data:{includeTitles:true},expected:201})).json();
await call(subscription.path,{expected:404});
assert.match(await (await call(rotated.path)).text(),/私密训练/);
await call(api + "/calendar/subscription", {method:"DELETE",cookie,expected:204});
await call(rotated.path,{expected:404});
await call(api + "/records/" + entry.id,{method:"DELETE",cookie,expected:204});
assert.equal((await (await call(api + "/records?trash=true",{cookie})).json()).length,1);
await call(api + "/records/" + entry.id + "/restore",{method:"POST",cookie,expected:204});
assert.ok(published.version > entry.version);
assert.deepEqual((await (await call(space)).json()).records,[]);
await call(api + "/export",{cookie});
await call(api + "/auth/logout",{method:"POST",cookie,expected:204});
await call(api + "/records",{cookie,expected:401});
console.log("Smoke checks passed");
