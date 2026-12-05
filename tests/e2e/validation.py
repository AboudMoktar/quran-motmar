# Validation dans un vrai navigateur (Chrome + Playwright Python) contre les émulateurs.
# Lancement : npm run test:browser  (projet demo-quran-motmar, jamais la production)
import asyncio, json, urllib.request, shutil, os
from playwright.async_api import async_playwright
BASE="http://127.0.0.1:4173"
FS="http://127.0.0.1:8080/v1/projects/demo-quran-motmar/databases/(default)/documents"
def rest(method, path, body=None):
    req=urllib.request.Request(f"{FS}/{path}", method=method, data=json.dumps(body).encode() if body else None, headers={"Authorization":"Bearer owner","Content-Type":"application/json"})
    try: return json.loads(urllib.request.urlopen(req).read() or b"{}")
    except Exception as e: return {"error":str(e)}
def sheet(doc):
    r=rest("GET",f"attendance/{doc}")
    f=r.get("fields",{}).get("records",{}).get("mapValue",{}).get("fields",{})
    return {k:v.get("booleanValue") for k,v in f.items()} if "fields" in r else None
R={}
async def login(page,user):
    await page.goto(BASE); await page.wait_for_timeout(1200)
    await page.fill('input[type=text]',user); await page.fill('input[type=password]',"demo1234")
    await page.click('button[type=submit]'); await page.wait_for_timeout(2500)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        # ---- A. 3 rôles : tous les écrans, erreurs de permission
        screens={"admin":["/dashboard","/students","/students/s1","/attendance","/classes","/teachers","/payments","/finance","/reports","/messages","/progress","/notebook","/pedagogical-dashboard","/classes-progress","/teachers-tracking","/logs","/trash","/settings","/more"],
                 "idara":["/dashboard","/students","/students/s9","/attendance","/payments","/finance","/reports","/messages","/settings","/trash","/teachers","/logs"],
                 "farouk":["/attendance","/students","/students/s1","/notebook","/progress","/payments","/pedagogical-dashboard"]}
        for user,paths in screens.items():
            ctx=await b.new_context(viewport={"width":390,"height":844}); page=await ctx.new_page()
            errs=[]
            page.on("console", lambda m,e=errs: e.append(m.text[:160]) if m.type=="error" and ("permission" in m.text.lower() or "insufficient" in m.text.lower() or "PERMISSION" in m.text) else None)
            page.on("pageerror", lambda x,e=errs: e.append("JS: "+str(x)[:160]))
            await login(page,user)
            for pth in paths:
                await page.goto(BASE+pth); await page.wait_for_timeout(1800)
            R[f"écrans {user}"]=f"{len(paths)} écrans, erreurs: {errs or 'aucune'}"
            if user=="admin":
                await page.goto(BASE+"/settings"); await page.wait_for_timeout(1500)
                await page.fill('input[type=password][autocomplete=new-password]',"phrase-de-validation")
                async with page.expect_download() as dl:
                    await page.get_by_text("تحميل نسخة احتياطية").click()
                d=await dl.value; await d.save_as("/tmp/qm-app-backup.encrypted.json")
                await page.wait_for_timeout(500)
                R["sauvegarde depuis l'application"]=(await page.locator('[role=status]').first.inner_text())[:160]
            await ctx.close()
        # ---- B. Présences hors ligne avec fermeture de l'application
        prof="/tmp/qm-pw-profile"; shutil.rmtree(prof, ignore_errors=True)
        ctx=await p.chromium.launch_persistent_context(prof, executable_path="/usr/bin/google-chrome", args=["--no-sandbox"], viewport={"width":390,"height":844})
        page=ctx.pages[0] if ctx.pages else await ctx.new_page()
        await login(page,"farouk")
        await page.goto(BASE+"/attendance"); await page.wait_for_timeout(2500)
        today=await page.eval_on_selector('input[type=date]','e=>e.value'); doc=f"c1_{today}"
        before=sheet(doc)
        await ctx.set_offline(True); await page.evaluate("window.dispatchEvent(new Event('offline'))")
        rows=page.locator("main ul li button, main .space-y-2 button")
        await page.locator("main button").nth(0).click()
        await page.get_by_text("حفظ").last.click(); await page.wait_for_timeout(800)
        await page.get_by_text("حفظ").last.click(); await page.wait_for_timeout(800)
        q=json.loads(await page.evaluate("localStorage.getItem('quran_motmar_attendance_queue_v1')") or "[]")
        R["hors ligne : 2 enregistrements de la même feuille"]=f"{len(q)} entrée(s) en file (attendu 1)"
        local=q[0]["records"] if q else {}
        await ctx.close()   # fermeture complète de l'application
        ctx=await p.chromium.launch_persistent_context(prof, executable_path="/usr/bin/google-chrome", args=["--no-sandbox"], viewport={"width":390,"height":844}, offline=True)
        page=ctx.pages[0] if ctx.pages else await ctx.new_page()
        await page.goto(BASE+"/attendance"); await page.wait_for_timeout(3000)
        q=json.loads(await page.evaluate("localStorage.getItem('quran_motmar_attendance_queue_v1')") or "[]")
        body=await page.inner_text("body")
        R["après fermeture et réouverture hors ligne"]=f"file: {len(q)} ; application affichée: {'الحضور' in body} ; panneau: {'أوراق محفوظة على الهاتف' in body}"
        # un autre téléphone modifie la même feuille pendant ce temps → conflit attendu
        other={k: (not v) for k,v in (before or {}).items()}
        other["s99"]=True
        rest("PATCH",f"attendance/{doc}?updateMask.fieldPaths=records",{"fields":{"records":{"mapValue":{"fields":{k:{"booleanValue":v} for k,v in other.items()}}}}})
        await ctx.set_offline(False); await page.evaluate("window.dispatchEvent(new Event('online'))"); await page.wait_for_timeout(5000)
        q=json.loads(await page.evaluate("localStorage.getItem('quran_motmar_attendance_queue_v1')") or "[]")
        R["retour réseau avec modification concurrente"]=f"statut: {q[0]['status'] if q else 'aucun'} ; serveur inchangé: {sheet(doc)==other}"
        await page.goto(BASE+"/attendance"); await page.wait_for_timeout(2000)
        await page.get_by_text("اعتماد نسخة الهاتف").click(); await page.wait_for_timeout(2500)
        q=json.loads(await page.evaluate("localStorage.getItem('quran_motmar_attendance_queue_v1')") or "[]")
        final=sheet(doc) or {}
        ok=all(final.get(k)==v for k,v in local.items()) and final.get("s99") is True
        R["résolution « نسخة الهاتف »"]=f"file: {len(q)} ; marques du téléphone appliquées et s99 conservé: {ok}"
        await ctx.close(); await b.close()
    for k,v in R.items(): print(f"- {k} : {v}")
asyncio.run(main())
