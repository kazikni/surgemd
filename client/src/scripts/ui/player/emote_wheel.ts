import { v2, type Vec2 } from "common/engine/core.ts";
import { HideElement, type InputActionEvent, InputEventType, ShowElement } from "common/engine/web.ts";
import { InputActionType } from "common/scripts/net/input_packet.ts";
import { GameObjectDefinitionType } from "common/scripts/definitions/utils.ts";
import { type BadgeDef } from "common/scripts/definitions/loadout/badges.ts";
import { type EmoteDef } from "common/scripts/definitions/loadout/emotes.ts";
import { type PingDef } from "common/scripts/definitions/loadout/pings.ts";
import { HumanUIModule } from "./human_ui.ts";

export type EmoteWheelMode="mouse"|"touch"|"gamepad"
const SIDES=["right","bottom","left","top"]
const PING_SIDES=["here","gift","alert","heal"]

export class EmoteWheelUI extends HumanUIModule{
    declare element:HTMLDivElement
    hover!:HTMLImageElement
    parts:HTMLImageElement[]=[]
    emotes:(EmoteDef|BadgeDef|PingDef|undefined)[]=[]
    pinging:boolean=false
    world_position:Vec2=v2.zero()

    mode?:EmoteWheelMode
    side:number=-1
    center:Vec2=v2.zero()

    action_down=(e:InputActionEvent)=>{
        if(e.action!=="emote_wheel"||this.mode)return
        const input=this.app.input
        const pressed=input.action_pressed(input.actions["emote_wheel"])
        if(pressed&&pressed.key===-1)this.open("gamepad")
        else this.open("mouse",this.mouse_position())
    }
    action_up=(e:InputActionEvent)=>{
        if(e.action!=="emote_wheel"||this.mode==="touch")return
        this.close(true)
    }
    touch_down=(e:PointerEvent)=>{
        if(this.mode!=="touch")return
        this.side=this.side_from_point(v2(e.clientX,e.clientY))
        this.close(true)
    }

    on_init(){
        this.element=this.root.parent.querySelector(".emote-wheel") as HTMLDivElement
        this.parts=Array.from(this.element.querySelectorAll(".emote-wheel-part"))
        this.hover=this.element.querySelector(".wheel-hover") as HTMLImageElement
        HideElement(this.element)
    }
    override on_activate(){
        this.app.input.listener.on(InputEventType.ActionDown,this.action_down)
        this.app.input.listener.on(InputEventType.ActionUp,this.action_up)
        HideElement(this.element)
    }
    override on_deactivate(){
        this.app.input.listener.off(InputEventType.ActionDown,this.action_down)
        this.app.input.listener.off(InputEventType.ActionUp,this.action_up)
    }
    on_destroy(){
        this.close(false)
        this.on_deactivate()
    }
    on_clear(){
        this.close(false)
    }
    on_signal(_signal:string,_content:unknown){}
    on_update(_dt:number){
        if(!this.mode)return
        if(!this.human?.scene.can_act){
            this.close(false)
            return
        }
        if(this.mode==="mouse"){
            this.side=this.side_from_point(this.mouse_position())
        }else if(this.mode==="gamepad"){
            const stick=this.app.input.right_stick
            this.side=v2.len(stick)>0.5?this.side_from_direction(stick):-1
        }
        this.update_hover()
    }

    open(mode:EmoteWheelMode,position?:Vec2){
        if(this.mode||!this.human?.scene.can_act)return
        this.mode=mode
        this.side=-1
        this.center=position??this.screen_center()
        this.pinging=this.human.scene.communication_mode
        this.world_position=mode==="mouse"?this.screen_to_world(this.center):v2.clone(this.human.position)
        this.element.style.left=`${this.center.x}px`
        this.element.style.top=`${this.center.y}px`
        this.load_emotes()
        this.update_hover()
        ShowElement(this.element)
        if(mode==="touch")document.addEventListener("pointerdown",this.touch_down)
    }
    close(use:boolean){
        if(!this.mode)return
        if(this.mode==="touch")document.removeEventListener("pointerdown",this.touch_down)
        this.mode=undefined
        HideElement(this.element)
        const emote=use?this.emotes[this.side]:undefined
        this.side=-1
        if(!emote||!this.human?.scene.can_act)return
        if(this.pinging)this.human.active.actions.push({type:InputActionType.ping,ping:emote.id_number!,position:this.world_position})
        else this.human.active.actions.push({type:InputActionType.emote,id:this.app.definitions.game_objects.keysString[emote.id_string]})
    }

    load_emotes(){
        const defs=this.app.definitions
        this.emotes=this.pinging
            ?PING_SIDES.map((s)=>defs.pings.getFromStringSafe(`ping_${s}`))
            :SIDES.map((s)=>defs.game_objects.valueString[this.app.save.settings.get_var(`loadout_emote_${s}`)] as EmoteDef|BadgeDef|undefined)
        for(let i=0;i<this.parts.length;i++){
            const e=this.emotes[i]
            const url=e?this.app.resources.get_frame(e.def_type===GameObjectDefinitionType.badge?e.id_string:`emote_${e.id_string}`)?.url:undefined
            if(!url){
                HideElement(this.parts[i])
                continue
            }
            if(this.parts[i].getAttribute("src")!==url)this.parts[i].src=url
            ShowElement(this.parts[i])
            this.parts[i].style.pointerEvents="none"
        }
    }
    update_hover(){
        const name=this.side===-1?"center":SIDES[this.side]
        const class_name=`wheel-hover wheel-hover-${name}`
        if(this.hover.className===class_name)return
        this.hover.className=class_name
        this.hover.src=this.side===-1?"/assets/img/menu/gui/emote_wheel_hover_center.svg":"/assets/img/menu/gui/emote_wheel_hover.svg"
    }

    mouse_position():Vec2{
        const rect=this.app.renderer.canvas.getBoundingClientRect()
        const mouse=this.app.input.real_mouse_position
        return v2(rect.left+mouse.x,rect.top+mouse.y)
    }
    screen_to_world(point:Vec2):Vec2{
        const canvas=this.app.renderer.canvas
        const rect=canvas.getBoundingClientRect()
        return this.human!.scene.camera.to_world_camera(v2(
            (point.x-rect.left)*canvas.width/Math.max(rect.width,1),
            (point.y-rect.top)*canvas.height/Math.max(rect.height,1)
        ))
    }
    screen_center():Vec2{
        const rect=this.app.renderer.canvas.getBoundingClientRect()
        return v2(rect.left+rect.width/2,rect.top+rect.height/2)
    }
    side_from_point(point:Vec2):number{
        const radius=this.element.offsetWidth/2
        const dir=v2.sub(point,this.center)
        const dist=v2.len(dir)
        if(dist<radius*0.2)return -1
        if(this.mode==="touch"&&dist>radius)return -1
        return this.side_from_direction(dir)
    }
    side_from_direction(dir:Vec2):number{
        const angle=(Math.atan2(dir.y,dir.x)*180/Math.PI+360)%360
        if(angle>=45&&angle<135)return 1
        if(angle>=135&&angle<225)return 2
        if(angle>=225&&angle<315)return 3
        return 0
    }
}
