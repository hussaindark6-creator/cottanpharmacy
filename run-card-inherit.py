# يتحقق أن خيارات المظهر العامة تؤثر على بطاقات التصميم الجديدة (يحتاج playwright)
from playwright.sync_api import sync_playwright
JS = """()=>{
 const S=DesignSchema, DC=DesignCards.create(S,{});
 const vm=Object.assign({},DesignCards.SAMPLE[0],{price:'100',oldPrice:'200',desc:'وصف',low:2,inStock:true,brand:'ماركة'});
 const comps=['image','badge','wishlist','brand','name','desc','price','oldPrice','discount','stock','addToCart'].map(c=>({c,on:true,p:{}}));
 document.body.innerHTML=Object.keys(S.CARD_LAYOUTS).filter(l=>l!=='classic').map(l=>DC.renderCard({id:'t',layout:l,p:{},comps},vm,{})).join('');
 const all=(s,f)=>[...document.querySelectorAll(s)].map(e=>f(getComputedStyle(e)));
 const tests=[['card-desc','hidden','.dnc-desc',c=>c.display,'none'],['card-oldprice','hidden','.dnc-old',c=>c.display,'none'],['card-stock','hidden','.dnc-stock',c=>c.display,'none'],['card-wish','hidden','.dnc-wish',c=>c.display,'none'],['card-shadow','none','.dnc',c=>c.boxShadow,'none'],['card-align','center','.dnc-name',c=>c.textAlign,'center'],['price-style','accent','.dnc-price',c=>c.color,null]];
 const out={};
 for(const [k,v,sel,f,want] of tests){const d=document.documentElement,before=all(sel,f);d.setAttribute('data-lk-'+k,v);const after=all(sel,f);d.removeAttribute('data-lk-'+k);
  out[k]=[after.length, after.filter((x,i)=>want?x===want:x!==before[i]).length];}
 const d=document.documentElement, one=(p,a)=>{document.body.innerHTML=DC.renderCard({id:'o',layout:'modern-shop',p,comps:a},vm,{});};
 const own=comps.map(c=>c.c==='addToCart'?{c:c.c,on:true,p:{style:'bag'}}:c.c==='price'?{c:c.c,on:true,p:{style:'bold'}}:c);
 const has=s=>document.querySelector(s)?1:0;
 d.setAttribute('data-lk-add-btn','wide'); d.setAttribute('data-lk-price-style','accent');
 one({},comps); out['زر عام يُورَث']=[1,has('.dnc-btn-wide')];
 const inherited=getComputedStyle(document.querySelector('.dnc-price')).color;
 one({},own); out['زر البطاقة يغلب العام']=[1,has('.dnc-btn-bag')];
 out['سعر البطاقة يغلب العام']=[1,getComputedStyle(document.querySelector('.dnc-price')).color!==inherited?1:0];
 d.setAttribute('data-lk-add-btn','cart'); one({},comps); out['الافتراضي يبقي شكل التخطيط']=[1,has('.dnc-btn-cart')];
 return out;
}"""
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page()
    pg.set_content('<html dir="rtl"><head></head><body></body></html>')
    for f in ['look-registry.js', 'design-schema.js', 'design-cards.js']: pg.add_script_tag(path=f)
    pg.add_style_tag(path='style.css')
    r = pg.evaluate(JS); b.close()
for k,(n,ok) in r.items(): print(k, f'{ok}/{n}')
