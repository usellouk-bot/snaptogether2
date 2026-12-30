// סטאבים משותפים לסימולציה: Firebase וספריות CDN מוחלפים, בלי רשת אמיתית.
// החנות בזיכרון (__store) מדמה מסמכים, טרנזקציות ו-cursor כדי שאפשר
// יהיה להוכיח זרימות מקצה לקצה (הזמנת מנהל, הסתרה, מחיקה, pagination).
const FIREBASE_STUB = `
window.__savedDocs=[];window.__authCalls=[];window.__eventDoc=null;window.__photosDocs=[];
window.__store={};window.__queries=[];
(function(){
  function clone(d){return d==null?d:JSON.parse(JSON.stringify(d));}
  function makeDoc(c,id){var key=c+'/'+id;return{id:id,_c:c,_id:id,path:key,
    set:function(d,opts){
      window.__savedDocs.push({collection:c,id:id,data:clone(d||{})});
      if(opts&&opts.merge&&window.__store[key]) Object.assign(window.__store[key],clone(d||{}));
      else window.__store[key]=clone(d||{});
      return Promise.resolve();},
    update:function(d){
      window.__savedDocs.push({collection:c,id:id,update:true,data:clone(d||{})});
      if(!window.__store[key]) window.__store[key]={};
      Object.assign(window.__store[key],clone(d||{}));
      // עדכון תמונה משתקף גם ב-__photosDocs (מקור הגלריה בסימולציה)
      window.__photosDocs.forEach(function(p){if(p.id===id)Object.assign(p,clone(d||{}));});
      return Promise.resolve();},
    get:function(){
      if(window.__store[key])return Promise.resolve({exists:true,id:id,ref:makeDoc(c,id),
        data:function(){return clone(window.__store[key]);}});
      if(c==='events'&&window.__eventDoc)return Promise.resolve({exists:true,id:id,ref:makeDoc(c,id),
        data:function(){return clone(window.__eventDoc);}});
      return Promise.resolve({exists:false,id:id,ref:makeDoc(c,id),data:function(){return null;}});},
    delete:function(){
      window.__savedDocs.push({collection:c,id:id,deleted:true});
      delete window.__store[key];
      window.__photosDocs=window.__photosDocs.filter(function(p){return p.id!==id;});
      return Promise.resolve();},
    collection:function(s){return makeCollection(c+'/'+id+'/'+s);},
    onSnapshot:function(cb){var self=this;self.get().then(function(snap){cb(snap);});return function(){};}};}
  function makeCollection(n,isGroup){
    var q={_where:[],_order:null,_limit:null,_startAfter:null,
    doc:function(id){return makeDoc(n,id||'auto-id');},
    add:function(d){var id='auto-'+Math.random().toString(36).slice(2,9);
      window.__savedDocs.push({collection:n,id:id,data:clone(d||{})});
      window.__store[n+'/'+id]=clone(d||{});
      return Promise.resolve({id:id,ref:makeDoc(n,id)});},
    where:function(f,op,v){q._where.push([f,op,v]);
      window.__queries.push({collection:n,where:[f,op,v]});return q;},
    orderBy:function(f,dir){q._order=[f,dir];
      window.__queries.push({collection:n,orderBy:[f,dir]});return q;},
    limit:function(v){q._limit=v;return q;},
    startAfter:function(doc){q._startAfter=doc&&doc.id;return q;},
    get:function(){
      var raw;
      if(n.indexOf('/photos')>=0&&window.__photosDocs.length){
        raw=window.__photosDocs.map(function(d,i){return{id:d.id||('doc-'+i),data:clone(d)};});
      }else if(isGroup){
        raw=Object.keys(window.__store)
          .filter(function(k){var parts=k.split('/');return parts.length>=2&&parts[parts.length-2]===n;})
          .map(function(k){var parts=k.split('/');return{id:parts[parts.length-1],path:k,data:clone(window.__store[k])};});
      }else{
        raw=Object.keys(window.__store)
          .filter(function(k){return k.indexOf(n+'/')===0&&k.slice(n.length+1).indexOf('/')<0;})
          .map(function(k){return{id:k.slice(n.length+1),data:clone(window.__store[k])};});
      }
      q._where.forEach(function(w){
        if(w[1]==='==') raw=raw.filter(function(d){return d.data[w[0]]===w[2];});
      });
      if(q._order){
        var f=q._order[0],dir=q._order[1]==='desc'?-1:1;
        raw.sort(function(a,b){return ((a.data[f]||0)-(b.data[f]||0))*dir;});
      }
      if(q._startAfter){
        var idx=raw.findIndex(function(d){return d.id===q._startAfter;});
        if(idx>=0) raw=raw.slice(idx+1);
      }
      if(q._limit!=null) raw=raw.slice(0,q._limit);
      var docs=raw.map(function(d){var ref=d.path?makeDoc(d.path.split('/').slice(0,-1).join('/'),d.id):makeDoc(n,d.id);
        return{id:d.id,ref:ref,data:function(){return clone(d.data);}};});
      return Promise.resolve({docs:docs,empty:!docs.length,
        forEach:function(cb){docs.forEach(cb);}});},
    count:function(){return{get:function(){return q.get().then(function(snap){
      return{data:function(){return{count:snap.docs.length};}};});}};},
    onSnapshot:function(cb,err){q.get().then(cb).catch(function(e){if(err)err(e);});return function(){};}};
    return q;}
  function user(e){var email=e||'owner@sim.test';
    // כל אימייל הוא חשבון נפרד, כמו Firebase אמיתי; בעל הסימולציה נשאר sim-owner.
    var uid=email==='owner@sim.test'?'sim-owner'
      :'sim-user-'+email.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
    var u={uid:uid,isAnonymous:false,email:email,
      displayName:email==='owner@sim.test'?'Sim Owner':email.split('@')[0],
      updateProfile:function(p){if(p&&p.displayName)u.displayName=p.displayName;return Promise.resolve();},
      reauthenticateWithCredential:function(){return Promise.resolve();},
      updatePassword:function(){return Promise.resolve();}};
    return u;}
  var a={currentUser:null,languageCode:null,
    setPersistence:function(mode){window.__authCalls.push(['persistence',mode]);return Promise.resolve();},
    onAuthStateChanged:function(cb){setTimeout(function(){cb(a.currentUser);},0);},
    signInAnonymously:function(){window.__authCalls.push(['anon']);var u={uid:'sim-anon',isAnonymous:true};a.currentUser=u;return Promise.resolve({user:u});},
    signInWithEmailAndPassword:function(e){var u=user(e);a.currentUser=u;return Promise.resolve({user:u});},
    createUserWithEmailAndPassword:function(e){var u=user(e);a.currentUser=u;return Promise.resolve({user:u});},
    sendPasswordResetEmail:function(e){window.__authCalls.push(['reset',e]);return Promise.resolve();},
    signOut:function(){window.__authCalls.push(['signOut']);a.currentUser=null;return Promise.resolve();}};
  window.firebase={initializeApp:function(){return{};},firestore:function(){return{collection:makeCollection,collectionGroup:function(n){return makeCollection(n,true);},
    runTransaction:function(fn){
      var tx={get:function(ref){return ref.get();},
        update:function(ref,d){return ref.update(d);},
        set:function(ref,d,opts){return ref.set(d,opts);},
        delete:function(ref){return ref.delete();}};
      return Promise.resolve().then(function(){return fn(tx);});},
    batch:function(){var ops=[];return{delete:function(r){ops.push(r);},
      commit:function(){window.__savedDocs.push({batchDeleted:ops.length});
        ops.forEach(function(r){delete window.__store[r._c+'/'+r._id];
          window.__photosDocs=window.__photosDocs.filter(function(p){return p.id!==r._id;});});
        return Promise.resolve();}};}};},auth:function(){return a;}};
  window.firebase.auth.EmailAuthProvider={credential:function(){return{};}};
  window.firebase.auth.Auth={Persistence:{LOCAL:'local',SESSION:'session',NONE:'none'}};
  window.firebase.firestore.FieldValue={serverTimestamp:function(){return Date.now();},increment:function(n){return n;},
    arrayUnion:function(x){return x;},delete:function(){return null;}};
})();
`;
const LIB_STUBS = `
window.QRCode=function(el){if(el)el.textContent='QR';};
window.QRCode.CorrectLevel={H:2,M:0,L:1,Q:3};
window.jsQR=function(){return null;};
window.JSZip=function(){this.files={};this.file=function(n){this.files[n]=1;};this.folder=function(){var self=this;return{file:function(n){self.files[n]=1;}};};this.generateAsync=function(){return Promise.resolve(new Blob(['x']));};};
window.saveAs=function(){window.__saveAs=(window.__saveAs||0)+1;};
`;
async function stubRoutes(page) {
  await page.route('**/firebase-*-compat.js', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: FIREBASE_STUB }));
  await page.route(/cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net\/npm\/jsqr/, r =>
    r.fulfill({ status: 200, contentType: 'application/javascript', body: LIB_STUBS }));
  await page.route(/fonts\.googleapis\.com|fonts\.gstatic\.com|images\.unsplash\.com/, r =>
    r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
}
module.exports = { FIREBASE_STUB, LIB_STUBS, stubRoutes };
