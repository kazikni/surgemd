import { HideElement, InputEventType, type InputKeyEvent, Key, ShowElement, UIModule } from "common/engine/web.ts";
import { FinishAction, type GameOver, GameoverPacket, GameOverType } from "common/scripts/net/gameover_packet.ts";
import { type Application } from "../main/app.ts";
import { type PlayScene } from "../scenes/play/scene.ts";
import { PlaySceneUI } from "./manager.ts";
import { Packet } from "common/engine/core.ts";

function esc(text:string):string{
    return text.replace(/[&<>"']/g,(c)=>`&#${c.charCodeAt(0)};`)
}
const action_names:Record<FinishAction,string>={
    [FinishAction.Exit]:"exit",
    [FinishAction.Restart]:"restart",
    [FinishAction.Respawn]:"respawn",
    [FinishAction.Custom]:"continue",
}

export class GameOverUI extends UIModule<Application>{
    declare scene:PlayScene
    declare root:PlaySceneUI
    current?:GameOver

    classic!:HTMLDivElement
    restart!:HTMLDivElement
    message!:HTMLDivElement
    action_btn!:HTMLButtonElement
    menu_btn!:HTMLButtonElement

    key_down=(e:InputKeyEvent)=>{
        if(e.key!==Key.R||this.current?.type!==GameOverType.Restart)return
        if(this.app.scene!==this.scene||!this.scene.can_act)return
        this.root.finish_action(this.current.finish_action)
    }

    constructor(scene:PlayScene){
        super()
        this.scene=scene
    }
    on_init(){
        this.classic=document.querySelector("#normal-gameover-container") as HTMLDivElement
        this.restart=document.querySelector("#restart-gameover-container") as HTMLDivElement
        this.message=document.querySelector("#gameover-main-message") as HTMLDivElement
        this.action_btn=document.querySelector("#gameover-action-btn") as HTMLButtonElement
        this.menu_btn=document.querySelector("#gameover-menu-btn") as HTMLButtonElement

        this.action_btn.onclick=()=>{
            if(this.current)this.root.finish_action(this.current.finish_action)
        }
        this.menu_btn.onclick=()=>this.root.finish_action(FinishAction.Exit)
        this.restart.onclick=()=>{
            if(this.current)this.root.finish_action(this.current.finish_action)
        }
        this.app.input.listener.on(InputEventType.KeyDown,this.key_down)
        this.hide()
    }
    show(g:GameOver){
        this.hide()
        this.current=g
        const tr=this.app.translation
        const action=action_names[g.finish_action]
        if(g.dead)this.app.sounds.play(this.app.resources.get_sound("ui_death"),{bus:"ui"})

        if(g.type===GameOverType.Restart){
            this.restart.innerHTML=`<div class="go-message">${tr.get(`gameover.press.${action}`)}</div>`
            this.restart.classList.remove("hidden")
            return
        }

        if(g.win)this.message.innerHTML=tr.get("gameover.you-win")
        else if(g.killerName!==undefined){
            const badge=g.killerBadge!==undefined?this.app.definitions.badges.getFromNumberSafe(g.killerBadge):undefined
            const url=badge?this.app.resources.get_frame(badge.id_string)?.url:undefined
            this.message.innerHTML=tr.get("gameover.eliminated-by",{
                player:`<span id="gameover-eliminator">${esc(g.killerName)}${url?`<img class="badge-icon" src="${esc(url)}">`:""}</span>`
            })
        }else this.message.innerHTML=tr.get("gameover.you-died")

        this.action_btn.textContent=tr.get(`gameover.actions.${action}`)
        this.menu_btn.textContent=tr.get("gameover.actions.exit")
        if(g.finish_action===FinishAction.Exit)HideElement(this.menu_btn)
        else ShowElement(this.menu_btn)
        HideElement(this.root.parent)
        ShowElement(this.classic)
    }
    hide(){
        this.current=undefined
        HideElement(this.classic)
        this.restart.classList.add("hidden")
        ShowElement(this.root.parent)
    }
    on_signal(signal:string,content:Packet){
        if(signal==="close"){
            this.hide()
        }else if(signal==="packet"){
            if(content.Name==="gameover"&&this.scene.kind!=="replay"){
                this.show((content as GameoverPacket).gameover)
            }
        }
    }
    on_update(_dt:number){}
    on_clear(){
        this.hide()
    }
    on_destroy(){
        this.app.input.listener.off(InputEventType.KeyDown,this.key_down)
        this.hide()
    }
}
