import { WebglRenderer } from "common/engine/web/rendering/renderer.ts";
import { Application } from "./main/app.ts";
import "../scss/main.scss"
import { FetchFileManager } from "common/engine/core.ts";
import { is_mobile } from "./main/config.ts";
import { BinFileManager, is_binary } from "./main/desktop.ts";

async function requestImmersive() {
    const el = document.documentElement;
    if (!document.fullscreenElement) {
        if (el.requestFullscreen) {
            await el.requestFullscreen({ navigationUI: "hide" });
        } else if ((el as any).webkitRequestFullscreen) {
            await (el as any).webkitRequestFullscreen();
        }
    }
    if ((window as any).Capacitor?.Plugins?.StatusBar) {
        try {
            await (window as any).Capacitor.Plugins.StatusBar.hide();
        } catch {}
    }
}
//#if defined(is_web_port)
if(is_mobile){
    document.addEventListener("touchstart", requestImmersive);
    document.addEventListener("visibilitychange", async () => {
        if ((!document.hidden)) {
            await requestImmersive();
        }
    })
}
//#if defined(is_web_port)

const canvas=document.querySelector("#game-canvas") as HTMLCanvasElement
const renderer=new WebglRenderer(canvas)
const app = new Application(is_binary?new BinFileManager():new FetchFileManager(),renderer)
app.bind()
app.mainloop(true)

globalThis.app=app