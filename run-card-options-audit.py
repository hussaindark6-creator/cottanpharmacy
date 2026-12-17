# يقيس لكل خيار بطاقة: في كم شكلٍ يغيّر النتيجة المرئية فعلاً (يحتاج playwright)
from playwright.sync_api import sync_playwright
JS = """()=>{
 const S=DesignSchema, DC=DesignCards.create(S,{});
 const vm=Object.assign({},DesignCards.SAMPLE[0],{price:'100',oldPrice:'200',desc:'وصف طويل للمنتج '.repeat(12),name:'اسم منتج طويل جداً '.repeat(6),low:2,inStock:true,brand:'ماركة',discount:50,badge:'جديد',size:'50ml',rating:4.5,img:'x.png'});
 const names=Object.keys(S.CARD_COMPONENTS), layouts=Object.keys(S.CARD_LAYOUTS).filter(l=>l!=='classic');
 const st=document.head.appendChild(document.createElement('style'));
 const sig=(l,cp,cn,cv)=>{const card={id:'t',layout:l,p:cn===null&&cp?{[cp]:cv}:{},comps:names.map(c=>({c,on:true,p:c===cn?{[cp]:cv}:{}}))};
  st.textContent=DC.css({cards:[card]});document.body.innerHTML='<div style="width:260px">'+DC.renderCard(card,vm,{})+'</div>';
  return [...document.querySelectorAll('.dnc,.dnc *')].map(e=>{const c=getComputedStyle(e),r=e.getBoundingClientRect();return [c.color,c.backgroundColor,c.borderRadius,c.boxShadow,c.textAlign,c.fontSize,c.objectFit,c.padding,c.webkitLineClamp,Math.round(r.width),Math.round(r.height),e.textContent.length,e.className&&e.getAttribute('class')].join()}).join('|');};
 const vals={fg:'#FF0000',bg:'#00FF00',accent:'#FF00FF'}, out=[];
 const test=(cn,k,def)=>{const sp=l=>DC.supports({layout:l,comps:[]});const vs=def.v||(def.t==='text'?['نص']:[vals[k]||'#ff0000']);let n=0;
  const ls=cn?layouts.filter(l=>(sp(l)[cn]||[]).includes(k)):layouts;for(const l of ls){const base=sig(l,null,null);if(vs.some(v=>sig(l,k,cn,v)!==base))n++;} out.push([(cn||'البطاقة')+'.'+k,n,ls.length]);};
 for(const c of names)for(const [k,d] of Object.entries(S.CARD_COMPONENTS[c].props))test(c,k,d);
 const probe={bg:{},fg:{},accent:{},radius:{v:['none','lg','pill']},shadow:{v:['none','lift']},padX:{v:['none','lg','s','l']},padY:{v:['none','lg','s','l']},align:{v:['center','end']},hover:{v:['lift','zoom','reveal']}};
 for(const [k,d] of Object.entries(probe))test(null,k,d);
 return out;
}"""
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page()
    pg.set_content('<html dir="rtl"><head></head><body></body></html>')
    for f in ['look-registry.js', 'design-schema.js', 'design-cards.js']: pg.add_script_tag(path=f)
    for k, n, t in pg.evaluate(JS): print(k, f'{n}/{t}')
    b.close()
