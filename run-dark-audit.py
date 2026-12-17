# يفتح المتجر في الوضع الليلي ويبحث عن أسطح فاتحة متبقية أو نص ضعيف التباين (يحتاج playwright)
import sys
from playwright.sync_api import sync_playwright
JS = """()=>{
 const lum=c=>{const m=c.match(/[\\d.]+/g);if(!m||(m[3]!==undefined&&+m[3]<.2))return null;const f=v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)};return .2126*f(+m[0])+.7152*f(+m[1])+.0722*f(+m[2])};
 const bgOf=e=>{for(;e;e=e.parentElement){const l=lum(getComputedStyle(e).backgroundColor);if(l!==null)return l}return 1};
 const out={light:{},low:{}};let n=0;
 for(const e of document.querySelectorAll('body *')){const r=e.getBoundingClientRect();if(r.width<40||r.height<20)continue;const cs=getComputedStyle(e);if(cs.display==='none'||cs.visibility==='hidden')continue;n++;
  const l=lum(cs.backgroundColor);if(l!==null&&l>.8&&r.width*r.height>2500){const k=e.tagName.toLowerCase()+'.'+[...e.classList].slice(0,2).join('.');out.light[k]=(out.light[k]||0)+1}
  if(e.childNodes.length&&[...e.childNodes].some(x=>x.nodeType===3&&x.textContent.trim())){const a=lum(cs.color),b=bgOf(e);if(a!==null){const hi=Math.max(a,b)+.05,lo=Math.min(a,b)+.05;if(hi/lo<3){const k=e.tagName.toLowerCase()+'.'+[...e.classList].slice(0,2).join('.');out.low[k]=(out.low[k]||0)+1}}}}
 out.n=n;return out}"""
with sync_playwright() as p:
    b=p.chromium.launch()
    for w,name in [(390,'mobile')]:
        pg=b.new_page(viewport={'width':w,'height':844}); pg.on('pageerror',lambda e:None)
        pg.goto('file://'+__import__('os').getcwd()+'/index.html',wait_until='domcontentloaded'); pg.wait_for_timeout(1500)
        pg.evaluate("document.getElementById('dsLoader')&&document.getElementById('dsLoader').remove();document.querySelectorAll('[id*=oader],.page-loader').forEach(e=>e.remove())")
        pg.evaluate("()=>{document.documentElement.setAttribute('data-lk-dark-mode','toggle');DarkMode.apply({dark_mode:'toggle'});document.getElementById('dmToggle').click()}")
        pg.wait_for_timeout(700); print(pg.evaluate("document.documentElement.getAttribute('data-theme')"))
        IDS=['bundleDetailModal','consultModal','notifModal','orderSuccessModal','menuDrawer','view-account','view-brands','view-bundles','view-cart','view-categories','view-checkout','view-listing','view-offers','view-orders','view-product','view-wishlist','welcomeOfferModal']
        tot={'light':{},'low':{}}
        for i in IDS:
            r=pg.evaluate("(a)=>{const [id,JS]=a;const el=document.getElementById(id);if(!el)return null;const old=el.getAttribute('style');el.style.cssText+=';display:block!important;visibility:visible!important;opacity:1!important;transform:none!important;position:relative!important;height:auto!important';el.querySelectorAll('*').forEach(x=>{x.style.transition='none'});const f=eval('('+JS+')');const o=f();if(old===null)el.removeAttribute('style');else el.setAttribute('style',old);return o}",[i,JS])
            if not r: continue
            for k in ('light','low'):
                for c,n in r[k].items(): tot[k][i+' › '+c]=n
        print('أسطح فاتحة:',tot['light']); print('تباين ضعيف:',tot['low'])
        pg.screenshot(path='/mnt/user-data/outputs/dark-'+name+'.png')
    b.close()
