"""Two people on two devices, against the local server (wrangler dev on 8787, python3 -m http.server 8788 in the repo root)."""
import re
from playwright.sync_api import sync_playwright as sp
U='http://localhost:8788/konekta/app/'
with sp() as p:
    b=p.chromium.launch(); errs=[]
    def dev(w=1280,h=860):
        c=b.new_context(viewport={'width':w,'height':h},locale='en-PH');c.grant_permissions(['clipboard-read','clipboard-write'],origin='http://localhost:8788');g=c.new_page();g.on('pageerror',lambda e:errs.append(str(e)));g.set_default_timeout(6000);return g
    A=dev(); A.goto(U+'?lang=en#new',wait_until='domcontentloaded'); D='dialog[open]:last-of-type '
    A.fill('#nf','Reyes Family');A.fill('#nn','Ana Reyes');A.check('[name=ns][value=f]');A.fill('#nc','test-code');A.click(D+'[data-y]')
    code=A.inner_text('.code');A.click(D+'[data-y]');assert '#' not in A.url
    def add(g,kind,name,sex,extra=None,photo=False,more=False):
        g.click('[data-add]');g.click(f'[data-k={kind}]');g.fill('#fn',name);g.check(f'[name=fs][value={sex}]')
        if photo:
            with g.expect_file_chooser() as f:g.click('#fp')
            f.value.set_files('/tmp/face.jpg');g.wait_for_selector('.crop');g.fill('#cz','2');g.click(D+'[data-y]');g.wait_for_selector('#fav img')
        if extra:extra(g)
        g.click(D+'[data-y]');g.wait_for_selector('dialog',state='detached');g.wait_for_timeout(250)
    add(A,'sib','Ben Reyes','m')                       # no parents yet: an unknown parent is made
    add(A,'parent','Dan Reyes','m')                    # a second parent, also Ben's, married to the unknown one? not offered for unknown
    A.wait_for_timeout(400)
    t=A.inner_text('.side');assert 'Ben' in t and 'Dan' in t and 'Not known yet' in t,t
    A.click('.side [data-go]:has-text("Not known yet")');A.click('[data-edit]');A.fill('#fn','Mila Reyes');A.check('[name=fs][value=f]');A.click(D+'[data-y]');A.wait_for_selector('dialog',state='detached')
    A.click('.side [data-go]:has-text("Dan")')
    add(A,'parent','Kiko Reyes','m',photo=True);add(A,'sib','Tita Cely Cruz','f')
    A.click('.side [data-go]:has-text("Cely")');add(A,'child','Lito Cruz','m')
    A.click('.side [data-go]:has-text("Lito")');A.wait_for_timeout(300)
    assert "Lito is Ana's first cousin" in A.inner_text('.side'),A.inner_text('.side')
    assert A.evaluate("()=>Object.keys(localStorage).join()").count('konekta')>0
    A.wait_for_timeout(500);A.screenshot(path='/tmp/e1.png')
    # undo
    A.click('[data-add]');A.click('[data-k=friend]');A.fill('#fn','Mali Ito');A.check('[name=fs][value=m]');A.click(D+'[data-y]');A.click('#toast:has-text("Mali") button');A.wait_for_timeout(600);assert 'Mali' not in A.inner_text('.side')
    # invite
    A.click('[data-tab=admin]');A.click('[data-copyinv]');A.wait_for_timeout(200);link=re.search(r'http\S+',A.evaluate('navigator.clipboard.readText()')).group()
    B=dev(390,800);B.goto(link,wait_until='domcontentloaded');B.click('[data-lang=en]') if False else None
    B.fill('#jn','Lito Cruz');B.click(D+'[data-y]');B.wait_for_selector('[data-again]');assert 'Reyes' not in B.inner_text('body')
    A.reload(wait_until='domcontentloaded');A.click('[data-tab=admin]');A.click('[data-mok]');A.wait_for_timeout(600)
    B.click('[data-again]');B.wait_for_selector('#stage');B.click('[data-iam]');B.fill('#pq','lito');B.keyboard.press('Enter');B.wait_for_timeout(700)
    assert 'Ikaw ito' in B.inner_text('.side'),B.inner_text('body');B.screenshot(path='/tmp/e2.png')
    # the relative's change waits, then the organizer approves it
    B.click('[data-edit]');B.fill('#fk','Lits');B.click(D+'[data-y]');B.wait_for_timeout(700);assert 'Naipadala' in B.inner_text('#toast')
    A.reload(wait_until='domcontentloaded');A.wait_for_timeout(700);assert A.inner_text('#tabs i')=='1';A.click('[data-tab=admin]');A.wait_for_timeout(300);A.screenshot(path='/tmp/e3.png',full_page=True);A.click('[data-sok]');A.wait_for_timeout(700)
    B.reload(wait_until='domcontentloaded');B.wait_for_timeout(800);assert 'Lits' in B.inner_text('.side')
    # a member's new sibling order waits too
    B.click('.nd:has-text("Ana")');B.click('[data-order]');B.click('.ord li:first-child [data-mv="1"]');first=B.inner_text('.ord li:first-child b');B.click(D+'[data-y]');B.wait_for_timeout(700);assert 'Naipadala' in B.inner_text('#toast')
    A.reload(wait_until='domcontentloaded');A.wait_for_timeout(700);A.click('[data-tab=admin]');A.wait_for_timeout(300);w=A.inner_text('#main');assert 'Order of the siblings, eldest first: '+first in w,w[:400];A.click('[data-sok]');A.wait_for_timeout(700)
    B.reload(wait_until='domcontentloaded');B.wait_for_timeout(800);B.click('.nd:has-text("'+first.split()[0]+'")');B.wait_for_timeout(300);assert 'Panganay sa 2' in B.inner_text('.side'),B.inner_text('.side')
    # visits show to both
    B.click('[data-tab=pasko]');B.wait_for_timeout(200);A.click('[data-tab=pasko]');A.click('[data-tovisit]');A.wait_for_timeout(500);B.reload(wait_until='domcontentloaded');B.click('[data-tab=pasko]');B.check('[data-visit]');B.wait_for_timeout(700);A.reload(wait_until='domcontentloaded');A.wait_for_timeout(600);A.click('[data-tab=pasko]');assert 'Visited by: Lito Cruz' in A.inner_text('#main')
    # removed from the family: nothing stays on that phone
    A.click('[data-tab=admin]');A.click('.list [data-mrm]');A.click(D+'[data-y]');A.wait_for_timeout(700);B.reload(wait_until='domcontentloaded');B.wait_for_timeout(900);assert 'Reyes' not in B.inner_text('body') and 'Reyes' not in B.evaluate('JSON.stringify(localStorage)')
    # recovery code on a new phone, wrong code first
    E=dev();E.goto(U+'?lang=en',wait_until='domcontentloaded');E.fill('#sr','aaaa-aaaa');E.click('[data-f=rec] .btn');E.wait_for_timeout(300);assert "isn't right" in E.inner_text('[data-f=rec]');E.fill('#sr',code);E.click('[data-f=rec] .btn');E.wait_for_selector('.code');E.click(D+'[data-y]');E.wait_for_selector('#stage')
    # server away: the saved copy still opens, a change is taken back
    E.route('**/api/**',lambda r:r.abort());E.reload(wait_until='domcontentloaded');E.wait_for_selector('#stage');n=E.locator('.nd').count();E.click('[data-add]');E.click('[data-k=friend]');E.fill('#fn','Offline Guy');E.check('[name=fs][value=m]');E.click(D+'[data-y]');E.wait_for_timeout(500);assert 'No connection' in E.inner_text('#toast');assert 'Offline' not in E.inner_text('.side')
    print('two-device test passed; page errors:',errs);b.close()
