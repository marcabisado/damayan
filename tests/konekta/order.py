"""Moving sibling cards with a mouse, a finger, the list and the keyboard, on the sample family (python3 -m http.server 8788 in the repo root)."""
from playwright.sync_api import sync_playwright as sp
U='http://localhost:8788/konekta/app/?lang=en#demo'
with sp() as p:
    b=p.chromium.launch();errs=[]
    def go(**k):
        g=b.new_context(**k).new_page();g.on('pageerror',lambda e:errs.append(str(e)));g.set_default_timeout(5000);g.goto(U,wait_until='domcontentloaded');g.wait_for_timeout(900);return g
    mid=lambda g,i:(lambda r:(r['x']+r['width']/2,r['y']+r['height']/2))(g.locator(f'.nd[data-i={i}demo]').bounding_box())
    left=lambda g,a,c:mid(g,a)[0]<mid(g,c)[0]
    g=go(viewport={'width':1280,'height':860});assert left(g,'mia','pao')
    x,y=mid(g,'pao');mx,_=mid(g,'mia');g.mouse.move(x,y);g.mouse.down();g.mouse.move(x-30,y,steps=4);g.mouse.move(mx-40,y+10,steps=8);g.wait_for_timeout(150);g.screenshot(path='/tmp/drag.png');g.mouse.up();g.wait_for_timeout(700)
    assert left(g,'pao','mia');t=g.inner_text('#toast');assert 'by year, Mia is older than Paolo' in t,t
    g.click('#toast button');g.wait_for_timeout(700);assert left(g,'mia','pao')                      # undo
    x,y=mid(g,'nen');rx,_=mid(g,'rey');g.mouse.move(x,y);g.mouse.down();g.mouse.move(rx-50,y,steps=9);g.mouse.up();g.wait_for_timeout(700);assert left(g,'nen','rey') and left(g,'kyl','mia')   # families move along
    g.click('.nd[data-i=reydemo]');g.wait_for_timeout(300);assert 'Youngest of 2 siblings' in g.inner_text('.side')
    x,y=mid(g,'tes');before=mid(g,'rey');g.mouse.move(x,y);g.mouse.down();g.mouse.move(x+60,y,steps=5);g.mouse.up();g.wait_for_timeout(200);assert abs(mid(g,'rey')[0]-before[0]-60)<9   # a married-in card just moves the picture
    g.click('[data-order]');g.focus('.ord li:nth-child(2) [data-mv="-1"]');g.keyboard.press('Enter');g.wait_for_timeout(100);assert 'Rey' in g.inner_text('.ord li:first-child');r=g.locator('.ord li').nth(1).bounding_box();r0=g.locator('.ord li').nth(0).bounding_box();g.mouse.move(r['x']+100,r['y']+20);g.mouse.down();g.mouse.move(r0['x']+100,r0['y']+10,steps=6);g.mouse.up();assert 'Elena' in g.inner_text('.ord li:first-child');g.screenshot(path='/tmp/list.png');g.click('[data-yr]');g.wait_for_timeout(600);assert left(g,'rey','nen')
    # finger: a swipe moves the picture, a press then a move moves the card
    g=go(viewport={'width':390,'height':800},has_touch=True,is_mobile=True);c=g.context.new_cdp_session(g)
    def touch(k,x=0,y=0):c.send('Input.dispatchTouchEvent',{'type':k,'touchPoints':[] if k=='touchEnd' else [{'x':x,'y':y}]})
    def slide(x,y,to,hold):
        touch('touchStart',x,y);g.wait_for_timeout(hold)
        for n in range(1,11):touch('touchMove',x+(to-x)*n/10,y)
        g.wait_for_timeout(100);touch('touchEnd');g.wait_for_timeout(700)
    x,y=mid(g,'mia');slide(x,y,x+60,20);assert left(g,'mia','pao') and mid(g,'mia')[0]>x+40
    x,y=mid(g,'mia');px,_=mid(g,'pao');slide(x,y,min(px+40,380),520);assert left(g,'pao','mia')
    print('sibling order test passed; page errors:',errs);b.close()
