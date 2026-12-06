# Contrôle visuel de la refonte : captures de tous les écrans (3 rôles,
# clair/sombre, téléphone/tablette/ordinateur) + détection de débordement
# horizontal, d'image cassée et d'erreur JS. Émulateurs uniquement.
import asyncio, os
from playwright.async_api import async_playwright
BASE="http://127.0.0.1:4173"
OUT=os.environ.get("QM_SHOTS","/tmp/qm-shots"); os.makedirs(OUT,exist_ok=True)
ADMIN=["/dashboard","/students","/students/s1","/attendance","/classes","/teachers","/payments","/finance","/reports","/messages","/progress","/notebook","/pedagogical-dashboard","/classes-progress","/teachers-tracking","/logs","/trash","/settings","/more"]
PLAN=[("admin","phone",(390,844),ADMIN,["light","dark"]),
      ("admin","a14",(360,800),ADMIN,["light"]),
      ("admin","tablet",(820,1180),["/dashboard","/students","/payments","/reports","/more"],["light","dark"]),
      ("admin","desktop",(1366,768),["/dashboard","/students","/payments","/finance","/settings"],["light","dark"]),
      ("idara","phone",(390,844),["/dashboard","/students","/payments","/finance","/more"],["light"]),
      ("farouk","phone",(390,844),["/attendance","/students","/notebook","/progress","/payments","/pedagogical-dashboard"],["light","dark"])]
async def main():
    issues=[]; n=0
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        # écran de connexion
        for theme in ["light","dark"]:
            ctx=await b.new_context(viewport={"width":390,"height":844}); page=await ctx.new_page()
            await page.add_init_script(f"localStorage.setItem('theme','{theme}')")
            await page.goto(BASE); await page.wait_for_timeout(1200)
            await page.screenshot(path=f"{OUT}/login-{theme}.png"); n+=1
            await ctx.close()
        for user,dev,vp,paths,themes in PLAN:
            for theme in themes:
                ctx=await b.new_context(viewport={"width":vp[0],"height":vp[1]}); page=await ctx.new_page()
                await page.add_init_script(f"localStorage.setItem('theme','{theme}')")
                page.on("pageerror", lambda e,t=f"{user}/{dev}/{theme}": issues.append(f"JS {t}: {str(e)[:120]}"))
                await page.goto(BASE); await page.wait_for_timeout(1200)
                await page.fill('input[type=text]',user); await page.fill('input[type=password]',"demo1234")
                await page.click('button[type=submit]'); await page.wait_for_timeout(2500)
                for pth in paths:
                    await page.goto(BASE+pth); await page.wait_for_timeout(1600)
                    tag=f"{user}-{dev}-{theme}{pth.replace('/','_')}"
                    if await page.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1"):
                        issues.append(f"débordement horizontal {tag}")
                    broken=await page.evaluate("[...document.images].filter(i=>i.complete&&i.naturalWidth===0).map(i=>i.src).slice(0,3)")
                    if broken: issues.append(f"image cassée {tag}: {broken}")
                    await page.screenshot(path=f"{OUT}/{tag}.png", full_page=True); n+=1
                await ctx.close()
        await b.close()
    print(f"contrôle visuel : {n} captures dans {OUT} ; anomalies : {issues or 'aucune'}")
asyncio.run(main())
