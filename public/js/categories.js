(async function(){
 const root=document.getElementById("pageContent"); if(!root)return;
 let categories=[];
 async function load(){
  const data=await API.get("/api/categories");categories=data.categories;
  root.innerHTML=`<header class="page-heading"><h1>Categories</h1><p>Group your notes in a way that makes sense to you.</p></header><div class="panel"><form id="categoryForm" style="display:flex;gap:10px;margin-bottom:20px"><input id="categoryName" class="search" placeholder="New category name" maxlength="60" required><button class="btn">Add category</button></form><div id="categoryList"></div></div>`;
  document.getElementById("categoryList").innerHTML=categories.map(c=>`<div style="display:flex;justify-content:space-between;align-items:center;padding:13px 2px;border-bottom:1px solid var(--line)"><div><b>${escapeHTML(c.name)}</b><small style="display:block;color:var(--muted);margin-top:4px">${c.noteCount} active notes</small></div><div><button class="plain-btn" data-edit="${c.id}">Rename</button><button class="plain-btn" data-delete="${c.id}">Delete</button></div></div>`).join("");
  document.getElementById("categoryForm").addEventListener("submit",async e=>{e.preventDefault();try{await API.post("/api/categories",{name:document.getElementById("categoryName").value});showToast("Category added");load();}catch(err){showToast(err.message);}});
  document.getElementById("categoryList").addEventListener("click",async e=>{
   const edit=e.target.dataset.edit, del=e.target.dataset.delete;
   try{
    if(edit){const c=categories.find(x=>String(x.id)===edit);const name=prompt("New category name:",c.name);if(!name)return;await API.put(`/api/categories/${edit}`,{name});}
    if(del){if(!confirm("Delete this category? Its notes will be moved to Others."))return;await API.delete(`/api/categories/${del}`);}
    load();
   }catch(err){showToast(err.message);}
  });
 }
 try{await load();}catch(e){root.innerHTML=`<div class="empty-state">${escapeHTML(e.message)}</div>`;}
})();