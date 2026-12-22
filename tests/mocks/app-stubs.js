// סטאבים משותפים לסימולציה: Firebase וספריות CDN מוחלפים, בלי רשת אמיתית.
const FIREBASE_STUB = `
window.__savedDocs=[];window.__authCalls=[];window.__eventDoc=null;window.__photosDocs=[];
(function(){
  function makeDoc(c,id){return{id:id,
    set:function(d){window.__savedDocs.push({collection:c,id:id,data:JSON.parse(JSON.stringify(d||{}))});return Promise.resolve();},
    update:function(d){window.__savedDocs.push({collection:c,id:id,update:true,data:JSON.parse(JSON.stringify(d||{}))});return Promise.resolve();},
    get:function(){if(c==='events'&&window.__eventDoc)return Promise.resolve({exists:true,data:function(){return JSON.parse(JSON.stringify(window.__eventDoc));}});
      return Promise.resolve({exists:false,data:function(){return null;}});},
    delete:function(){return Promise.resolve();},
    collection:function(s){return makeCollection(c+'/'+id+'/'+s);},
    onSnapshot:function(){return function(){};}};}
  function makeCollection(n){var q={doc:function(id){return makeDoc(n,id||'auto-id');},
    add:function(d){window.__savedDocs.push({collection:n,id:'auto-id',data:JSON.parse(JSON.stringify(d||{}))});return Promise.resolve({id:'auto-id'});},
    where:function(){return q;},orderBy:function(){return q;},limit:function(){return q;},
    get:function(){var docs=(n.indexOf('/photos')>=0?window.__photosDocs:[]).map(function(d){return{data:function(){return JSON.parse(JSON.stringify(d));}};});
      return Promise.resolve({docs:docs,empty:!docs.length,forEach:function(cb){docs.forEach(cb);}});},
    onSnapshot:function(){return function(){};}};return q;}
  function user(e){return{uid:'sim-owner',isAnonymous:false,email:e||'owner@sim.test',displayName:'Sim Owner',
    updateProfile:function(){return Promise.resolve();},reauthenticateWithCredential:function(){return Promise.resolve();},
    updatePassword:function(){return Promise.resolve();}};}
  var a={currentUser:null,languageCode:null,
    onAuthStateChanged:function(cb){setTimeout(function(){cb(a.currentUser);},0);},
    signInAnonymously:function(){var u={uid:'sim-anon',isAnonymous:true};a.currentUser=u;return Promise.resolve({user:u});},
    signInWithEmailAndPassword:function(e){var u=user(e);a.currentUser=u;return Promise.resolve({user:u});},
    createUserWithEmailAndPassword:function(e){var u=user(e);a.currentUser=u;return Promise.resolve({user:u});},
    sendPasswordResetEmail:function(e){window.__authCalls.push(['reset',e]);return Promise.resolve();},
    signOut:function(){a.currentUser=null;return Promise.resolve();}};
  window.firebase={initializeApp:function(){return{};},firestore:function(){return{collection:makeCollection};},auth:function(){return a;}};
  window.firebase.auth.EmailAuthProvider={credential:function(){return{};}};
  window.firebase.firestore.FieldValue={serverTimestamp:function(){return Date.now();},increment:function(n){return n;},
    arrayUnion:function(x){return x;},delete:function(){return null;}};
})();
`;
const LIB_STUBS = `
window.QRCode=function(el){if(el)el.textContent='QR';};
window.QRCode.CorrectLevel={H:2,M:0,L:1,Q:3};
window.jsQR=function(){return null;};
window.JSZip=function(){this.file=function(){};this.generateAsync=function(){return Promise.resolve(new Blob(['x']));};};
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
