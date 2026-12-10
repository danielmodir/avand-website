const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('friends overview shows people and groups together, tabs stay inside Add friend',()=>{const source=fs.readFileSync('frontend/demo/components/menu/menu.js','utf8');const c=vm.createContext({today:new Date(),t:k=>k,subHeader:t=>'<h>'+t+'</h>',state:{groups:[{id:'g'}]},friendListHtml:()=>'<button class="friend-person">Friend</button>',renderGroupsPane:()=>'<button class="group-person">Group</button>'});vm.runInContext(source.slice(source.indexOf('function renderFriendsPage()'),source.indexOf('function friendHistory(')),c);const html=c.renderFriendsPage();assert.match(html,/friend-person/);assert.match(html,/group-person/);assert.doesNotMatch(html,/data-friend-tab|friends-nav|inert/);assert.match(source,/data-friend-add-tab/)});

test('new-user search results retain username, code and inline actions in the same flat row hierarchy',()=>{
 const source=fs.readFileSync('frontend/demo/components/menu/menu.js','utf8');
 const c=vm.createContext({state:{connections:[]},escapeHtml:String,escapeAttr:String,initials:s=>s.slice(0,1),t:k=>k});
 vm.runInContext(source.slice(source.indexOf('function friendRowActions('),source.indexOf('async function refreshConnections(')),c);
 const html=c.friendRow({id:'new',username:'@sara.demo',name:'Display name',userId:'TJ-0001'});
 assert.match(html,/friend-person-action-row/);assert.match(html,/>sara.demo</);assert.doesNotMatch(html,/@sara.demo|Display name/);assert.match(html,/TJ-0001/);assert.match(html,/connect-request/);
});
