(function(){var c=document.querySelector(".ins-cookie");var v=null;try{v=localStorage.getItem("ins-cookie")}catch(x){}if(c&&!v){c.hidden=false}if(v==="ok"&&window.insGa)insGa();
document.addEventListener("click",function(e){var t=e.target.closest("[data-cookie]");if(t){try{localStorage.setItem("ins-cookie",t.dataset.cookie)}catch(x){}c.hidden=true;if(t.dataset.cookie==="ok"&&window.insGa)insGa()}
var n=e.target.closest(".ins-nav-toggle");if(n){n.parentNode.querySelector(".ins-nav").classList.toggle("open")}
var tb=e.target.closest("[data-tab]");if(tb){var w=tb.closest(".ins-tabs");w.querySelectorAll("[data-tab]").forEach(function(b){b.setAttribute("aria-selected",b===tb)});w.querySelectorAll("[data-panel]").forEach(function(p){p.hidden=p.dataset.panel!==tb.dataset.tab})}
var im=e.target.closest("[data-lightbox] img");if(im){var d=document.createElement("div");d.className="ins-lb";var i=document.createElement("img");i.src=im.src;i.alt=im.alt;d.appendChild(i);d.onclick=function(){d.remove()};document.body.appendChild(d)}
var ev=e.target.closest("[data-ev]");if(ev&&window.INS_EV){try{navigator.sendBeacon(window.INS_EV,new Blob([JSON.stringify({type:ev.dataset.ev,source:"website"})],{type:"application/json"}))}catch(x){}}});
document.querySelectorAll("form[data-ins-form]").forEach(function(f){f.addEventListener("submit",function(e){e.preventDefault();var out=f.querySelector("[data-out]");var data={};new FormData(f).forEach(function(v,k){data[k]=v});
f.querySelectorAll("input[type=checkbox]").forEach(function(cb){data[cb.name]=cb.checked});var btn=f.querySelector("button[type=submit]");btn.disabled=true;
fetch(f.action,{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({fields:data})}).then(function(r){return r.json().then(function(j){return{ok:r.ok,j:j}})}).then(function(r){
out.hidden=false;out.className=r.ok?"ok":"err";out.textContent=r.ok?f.dataset.success:(r.j.error&&r.j.error.message||"Invio non riuscito");if(r.ok)f.reset()}).catch(function(){out.hidden=false;out.className="err";out.textContent="Invio non riuscito"}).finally(function(){btn.disabled=false})})});
})();
