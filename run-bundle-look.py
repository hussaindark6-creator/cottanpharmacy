# يرسم كل تصميم بكج وكل نمط زر في متصفح ويتحقق من الوراثة (يحتاج playwright)
from playwright.sync_api import sync_playwright
card='<div class="bundle-strip"><div class="bundle-strip-media"></div><div class="bundle-strip-overlay"></div><div class="bundle-strip-body"><span class="bundle-strip-badge">وفّر 20%</span><h3 class="bundle-strip-title">بكج العناية</h3><span class="bundle-strip-sub">3 منتجات</span><div class="bundle-strip-price-row"><span class="bundle-strip-price">25,000</span><span class="bundle-strip-old">31,000</span></div></div><button class="bundle-strip-add">أضف للسلة</button></div>'
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1000,'height':600})
    frames=''
    for s in ['grid','horizontal','giftbox','showcase','compact','split','editorial','featured']:
        frames+=f'<div><p>{s}</p><iframe data-s="{s}" style="width:470px;height:460px;border:1px solid #ddd"></iframe></div>'
    pg.set_content('<body style="display:grid;grid-template-columns:1fr 1fr;gap:8px">'+frames+'</body>')
    css=open('style.css').read()
    for i,f in enumerate(pg.query_selector_all('iframe')):
        s=f.get_attribute('data-s'); fr=f.content_frame()
        fr.set_content(f'<html dir="rtl" data-lk-bundle-style="{s}"><head><style>{css}</style></head><body><div class="bundle-grid">{card}{card if s in ("grid","featured","compact","editorial") else ""}</div></body></html>')
        fr.evaluate("document.querySelectorAll('.bundle-strip-media').forEach(m=>m.style.background='#b9d3c2')")
    pg.screenshot(path='/mnt/user-data/outputs/bundle-styles.png',full_page=True)
    q=b.new_page(); q.set_content(f'<html data-lk-btn-style="outline" data-lk-btn-products="inherit" data-lk-btn-bundles="square" data-lk-btn-primary="inherit"><head><style>{css}</style></head><body><button class="p-bag-btn">a</button><button class="bundle-strip-add">b</button></body></html>')
    print(q.evaluate("[...document.querySelectorAll('button')].map(e=>getComputedStyle(e).borderTopWidth+' '+getComputedStyle(e).borderRadius)"))
    b.close()
