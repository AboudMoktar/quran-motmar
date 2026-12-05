# Validation dans un vrai navigateur (Chrome + Playwright Python) contre les émulateurs.
# Lancement : npm run test:browser  (projet demo-quran-motmar, jamais la production)
import asyncio
from playwright.async_api import async_playwright
BASE="http://127.0.0.1:4173"
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        out=[]
        for name,vp,ua in [("tablette",(820,1180),None),("ordinateur",(1366,768),None),("iphone",(390,844),"Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1")]:
            ctx=await b.new_context(viewport={"width":vp[0],"height":vp[1]}, user_agent=ua) if ua else await b.new_context(viewport={"width":vp[0],"height":vp[1]})
            page=await ctx.new_page(); errs=[]
            page.on("pageerror", lambda e: errs.append(str(e)[:120]))
            page.on("requestfailed", lambda r: errs.append("FAIL "+r.url[:100])); page.on("response", lambda r: errs.append(f"{r.status} {r.url[:100]}") if r.status>=400 else None)
            await page.goto(BASE); await page.wait_for_timeout(1000)
            await page.fill('input[type=text]',"admin"); await page.fill('input[type=password]',"demo1234")
            await page.click('button[type=submit]'); await page.wait_for_timeout(2500)
            for path in ["/dashboard","/payments","/finance"]:
                await page.goto(BASE+path); await page.wait_for_timeout(1500)
                over=await page.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1")
                if over: errs.append(f"débordement horizontal {path}")
            await page.goto(BASE+"/dashboard"); await page.wait_for_timeout(1500)
            await page.screenshot(path=f"/tmp/resp-{name}.png")
            out.append(f"{name} {vp}: {errs or 'aucune erreur, pas de débordement'}")
            await ctx.close()
        await b.close()
    print("\n".join(out))
asyncio.run(main())
