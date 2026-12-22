import { ColorM, v2 } from "common/engine/core.ts";
import { Graphics2D, HideElement, InputEventType, ShowElement } from "common/engine/web.ts";
import { type InputData } from "common/scripts/net/input_packet.ts";
import { GameItemType } from "common/scripts/definitions/utils.ts";
import { GameConstants, zIndexes } from "common/scripts/others/constants.ts";
import { type SelfStateUpdate } from "../instances/objects/human/active_human.ts";
import { HumanUIModule } from "./player/human_ui.ts";

interface JoystickElement extends HTMLElement{
    active:boolean
}
type JoystickEvent=CustomEvent<{x:number,y:number}>

export function mobile_ui_enabled():boolean{
    return document.body.classList.contains("game-mobile-version")
}

export class MobileUI extends HumanUIModule{
    declare element:HTMLDivElement
    left_joystick!:JoystickElement
    right_joystick!:JoystickElement

    btn_interact!:HTMLButtonElement
    btn_reload!:HTMLButtonElement
    btn_emotes!:HTMLButtonElement
    btn_toggle_map!:HTMLButtonElement

    movement={dir:0,scale:0}
    aim={angle:0,distance:0}
    aim_timer:number=0
    aiming:boolean=false
    use_weapon:boolean=false
    interact:boolean=false
    reload:boolean=false
    hand_type?:GameItemType

    aim_line?:Graphics2D
    aim_line_count:number=-1

    back_listener=()=>{
        this.app.input.emit({type:InputEventType.ActionDown,action:"escape"})
        this.app.input.emit({type:InputEventType.ActionUp,action:"escape"})
    }

    on_init(){
        this.element=document.createElement("div")
        this.element.id="game-mobile-gui"
        this.element.style.pointerEvents="none"
        this.element.innerHTML=`
            <smde-joystick id="left-joystick"></smde-joystick>
            <smde-joystick id="right-joystick"></smde-joystick>
            <div id="mobile-action-buttons">
                <button id="btn-mobile-interact"></button>
                <button id="btn-mobile-reload"></button>
                <button id="btn-mobile-emotes"></button>
                <button id="btn-mobile-toggle-map">X</button>
            </div>
        `
        this.left_joystick=this.element.querySelector("#left-joystick") as JoystickElement
        this.right_joystick=this.element.querySelector("#right-joystick") as JoystickElement
        this.btn_interact=this.element.querySelector("#btn-mobile-interact") as HTMLButtonElement
        this.btn_reload=this.element.querySelector("#btn-mobile-reload") as HTMLButtonElement
        this.btn_emotes=this.element.querySelector("#btn-mobile-emotes") as HTMLButtonElement
        this.btn_toggle_map=this.element.querySelector("#btn-mobile-toggle-map") as HTMLButtonElement

        HideElement(this.btn_toggle_map)
        for(const e of [this.left_joystick,this.right_joystick,this.btn_interact,this.btn_reload,this.btn_emotes,this.btn_toggle_map])e.style.pointerEvents="auto"

        this.left_joystick.addEventListener("joystickmove",(e)=>{
            const d=(e as JoystickEvent).detail
            this.movement.dir=Math.atan2(d.y,d.x)
            this.movement.scale=Math.min(v2.len(d),1)
            if(this.aim_timer<=0&&!this.aiming){
                this.aim.angle=this.movement.dir
                this.aim.distance=1
            }
        })
        this.left_joystick.addEventListener("joystickend",()=>{
            this.movement.scale=0
        })
        this.right_joystick.addEventListener("joystickmove",(e)=>{
            const d=(e as JoystickEvent).detail
            const dist=Math.min(v2.len(d),1)
            this.aim_timer=1
            this.aiming=true
            this.aim.angle=Math.atan2(d.y,d.x)
            this.aim.distance=dist
            this.use_weapon=this.hand_type===GameItemType.grenade||dist>0.97
        })
        this.right_joystick.addEventListener("joystickend",()=>{
            this.aim_timer=1
            this.aiming=false
            this.use_weapon=false
        })

        this.btn_interact.addEventListener("pointerdown",()=>{this.interact=true})
        this.btn_reload.addEventListener("pointerdown",()=>{this.reload=true})
        this.btn_emotes.addEventListener("pointerdown",(e)=>{
            e.stopPropagation()
            const wheel=this.human?.scene.ui.emote_wheel
            if(wheel?.mode)wheel.close(false)
            else wheel?.open("touch")
        })
        this.btn_toggle_map.addEventListener("pointerdown",()=>{this.human?.scene.ui.additional_info.toggle_fullscreen()})
        this.load_icon(this.btn_interact,"/assets/img/menu/gui/buttons/interaction_button.svg")
        this.load_icon(this.btn_reload,"/assets/img/menu/gui/buttons/reload_button.svg")
        this.load_icon(this.btn_emotes,"/assets/img/menu/gui/emote_wheel.svg")
        HideElement(this.btn_interact)
        HideElement(this.btn_reload)
        this.root.parent.appendChild(this.element)
    }
    override on_activate(){
        this.element.style.pointerEvents="none"
        document.body.classList.toggle("game-mobile-version",true)
        document.body.style.setProperty("--ui-panel-backdrop-filter","initial")
        self.addEventListener("mobile-back",this.back_listener)
    }
    override on_deactivate(){
        self.removeEventListener("mobile-back",this.back_listener)
        document.body.classList.toggle("game-mobile-version",false)
        document.body.style.removeProperty("--ui-panel-backdrop-filter")
    }
    async load_icon(btn:HTMLButtonElement,url:string){
        try{
            btn.innerHTML=await (await fetch(url)).text()
        }catch{
            btn.innerHTML=""
        }
    }
    on_destroy(){
        this.on_deactivate()
        this.element.remove()
        this.aim_line?.destroy()
        this.aim_line=undefined
    }
    on_clear(){
        this.movement.scale=0
        this.aiming=false
        this.use_weapon=false
        this.interact=false
        this.reload=false
        this.hand_type=undefined
        if(this.aim_line)this.aim_line.visible=false
        HideElement(this.btn_interact)
        HideElement(this.btn_reload)
    }
    on_update(dt:number){
        if(this.aim_timer>0)this.aim_timer-=dt
        this.update_aim_line()

        const fullscreen=this.human?.scene.ui.additional_info.fullscreen
        if(fullscreen) ShowElement(this.btn_toggle_map)
        else HideElement(this.btn_toggle_map)
    }
    update_aim_line(){
        const h=this.human
        if(!h||h.destroyed||h.dead||!this.aiming){
            if(this.aim_line)this.aim_line.visible=false
            return
        }
        if(!this.aim_line){
            this.aim_line=new Graphics2D()
            this.aim_line.initialize(h.scene.camera.ctx)
            this.aim_line.zIndex=zIndexes.UI
            h.scene.camera.add_object(this.aim_line)
        }
        const count=Math.ceil(11.5/Math.max(h.active.zoom,0.1))
        if(count!==this.aim_line_count){
            this.aim_line_count=count
            const ctx=this.aim_line.ctx
            ctx.clear()
            ctx.stroke_color=ColorM.mult_hsv(ColorM.hex(this.app.get_theme_color("primary")),0.95,0.6,0.95,0.9)
            ctx.line_width=0.1
            ctx.begin_path()
            let x=GameConstants.humanoid.radius+0.9
            for(let i=0;i<count;i++){
                ctx.move_to(x,0)
                ctx.line_to(x+0.5,0)
                x+=1
            }
            ctx.stroke()
        }
        this.aim_line.visible=true
        this.aim_line.layer=h.layer
        this.aim_line.position=h.container.position
        this.aim_line.rotation=this.aim.angle
    }
    on_signal(signal:string,content:unknown){
        switch(signal){
            case "self_state":{
                const state=content as SelfStateUpdate
                if(state.human!==this.human)break
                const slot=state.inventory.hand_slot
                this.hand_type=slot&&slot.count>0?slot.item?.item_type:undefined
                if(this.hand_type===GameItemType.gun){
                    ShowElement(this.btn_reload)
                    this.btn_reload.style.pointerEvents="auto"
                }else HideElement(this.btn_reload)
                break
            }
            case "interaction":{
                if(!this.human)break
                if(content!==undefined){
                    ShowElement(this.btn_interact)
                    this.btn_interact.style.pointerEvents="auto"
                }else HideElement(this.btn_interact)
                break
            }
        }
    }
    apply(input:InputData){
        input.movement.dir=this.movement.dir
        input.movement.scale=this.movement.scale
        input.rotation=this.aim.angle
        input.distance_to_aim=this.aim.distance
        input.use_weapon=this.use_weapon
        input.alt_use_weapon=false
        input.interact||=this.interact
        input.reload||=this.reload
        input.automatic=true
        this.interact=false
        this.reload=false
    }
}
