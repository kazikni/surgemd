import { CircleCollider2D, ColorM, gel_events, GELComponent, Numeric, Stream, v2 } from "common/engine/core.ts";
import { Layers } from "common/scripts/others/constants.ts";
import { HideElement, InputActionEvent, InputEventType, ShowElement, UIModule } from "common/engine/web.ts";
import { InputAction, InputActionType, InputPacket, type InputData } from "common/scripts/net/input_packet.ts";
import { type Human } from "./human.ts";
import { type PlayScene } from "../../scenes/play/scene.ts";
import { type Application } from "../../main/app.ts";
import { ClientInventory } from "./inventory.ts";
import { InventoryUI } from "../../ui/player/inventory.ts";
import { apply_ui_theme } from "../../ui/theme.ts";
import { MobileUI } from "../../ui/mobile.ts";
import { BottomLeftModule } from "../../ui/player/bottom_left_container.ts";
import { type BelowTarget, type StaticBody } from "../static_body/static_body.ts";
import { input_popup } from "../../scenes/menu/def.ts";
import { type GameObject } from "../../main/gel.ts";
import { is_mobile } from "../../main/config.ts";

export interface SelfStateUpdate{
    dirty:{
        full:boolean
        action:boolean
    }
    action?:number
    health:number
    max_health:number
    boost_def:number
    boost:number
    max_boost:number
    inventory:ClientInventory
    human:ActiveHuman
}
export type ActiveHuman=Human&{
    active:{
        zoom:number
        f1?:Function
        f2?:Function
        inventory:ClientInventory
        actions:InputAction[]
        ui?:UIModule<Application>[]
        mobile?:MobileUI
        below:Set<BelowTarget>
        interaction?:GameObject

        fire:boolean
        fire_alt:boolean
    }
    scene:PlayScene
    _append_active():void
    decode_self(stream:Stream):void
    read_input():InputData
    release_active():void
    update_below():void
    update_interaction():void
}

export const active_human:GELComponent<ActiveHuman>={
    id_string:"active_human",
    events:{
        [gel_events.bind](){
            this.active={zoom:1,inventory:new ClientInventory(this.app.definitions),actions:[],below:new Set(),fire:false,fire_alt:false}
        },
        [gel_events.unbind](){
            this.release_active()
            HideElement(this.scene.ui.parent)
        },
        [gel_events.tick](dt:number){
            if(this.scene.active!==(this as unknown))return
            const cam=this.scene.camera
            cam.layer=this.layer
            this.app.sounds.set_reverb_level("underground",this.layer<=Layers.Underground?1:0,0.3)
            cam.position=this.container?this.container.position:this.position
            cam.zoom=Numeric.lerp(cam.zoom,this.active.zoom,Numeric.dt_expo_inter(5,dt))
            this.update_below()
            this.update_interaction()
            if(this.dead)return
            const input=this.read_input()

            this._rotation_set=!this.app.save.settings.get_var("game_client_rot")||this.controlled||this.downed||!this.scene.client
            if(!this._rotation_set){
                this.rotation=input.rotation
                this.container.rotation=input.rotation
            }
            this.scene.client?.emit_packet(new InputPacket(input))
        },
        [gel_events.destroy](){
            this.release_active()
            HideElement(this.scene.ui.parent)
        },
    },
    methods:{
        update_below(){
            const col=this.collider
            for(const t of this.active.below){
                if(!t.can_below(col)){
                    t.set_below(false)
                    this.active.below.delete(t)
                }
            }
            for(const o of this.manager.cells.get_objects(col,this.layer) as StaticBody[]){
                if(!o.below_targets)continue
                for(const t of o.below_targets){
                    if(this.active.below.has(t)||!t.can_below(col))continue
                    t.set_below(true)
                    this.active.below.add(t)
                }
            }
        },
        update_interaction(){
            let found:GameObject|undefined
            if(!this.dead&&!this.downed){
                const col=new CircleCollider2D(this.position,this.interaction_radius)
                for(const o of this.manager.cells.get_objects(col,this.layer) as GameObject[]){
                    if(o.id===this.id||o.destroyed||!o.can_interact(this))continue
                    found=o
                    break
                }
            }
            if(found===this.active.interaction)return
            this.active.interaction=found
            this.scene.ui.signal("interaction",found)
        },
        _append_active(){
            if(this.active.ui)return
            this.active.f1=this.app.input.listener.on(InputEventType.ActionDown,async(e:InputActionEvent)=>{
                if((e.element&&e.element!==this.app.renderer.canvas)||!this.scene.can_act)return
                switch(e.action){
                    case "fire":{
                        this.active.fire=true
                        break
                    }
                    case "fire_alt":{
                        this.active.fire_alt=true
                        break
                    }
                    case "message":{
                        if(this.app.menu_scene.popup.active.size>0)return
                        this.scene.can_act=false
                        const val:string=await this.app.menu_scene.popup.popup(input_popup("Exit?",undefined,undefined,50))
                        this.scene.can_act=true
                        if(val.length>0)this.active.actions.push({type:InputActionType.message,value:val})
                        break
                    }
                }
            })
            this.active.f2=this.app.input.listener.on(InputEventType.ActionUp,(e:InputActionEvent)=>{
                switch(e.action){
                    case "fire":{
                        this.active.fire=false
                        break
                    }
                    case "fire_alt":{
                        this.active.fire_alt=false
                        break
                    }
                }
            })
            this.scene.camera.position=v2.clone(this.position)
            this.active.ui=[new InventoryUI((a)=>this.active.actions.push(a)),new BottomLeftModule()]
            if(is_mobile){
                this.active.mobile=new MobileUI()
                this.active.ui.push(this.active.mobile)
            }
            for(const m of this.active.ui)this.scene.ui.add(m)
            apply_ui_theme(this.app,this.scene.ui.parent)
            if(this.active.inventory.groups.length>0)this.scene.ui.signal("inventory",this.active.inventory)
            ShowElement(this.scene.ui.parent)
        },
        decode_active(stream:Stream){
            const self_state:SelfStateUpdate={
                dirty:{
                    full:false,
                    action:false,
                },
                health:0,
                max_health:0,
                boost_def:0,
                boost:0,
                max_boost:0,
                inventory:this.active.inventory,
                human:this

            }
            const [
                dirty_full,
                dirty_action,has_action,
                dirty_colors
            ]=stream.read_boolean_group()
            self_state.dirty.full=dirty_full
            self_state.dirty.action=dirty_action||dirty_full

            this.active.zoom=stream.read_float32()

            self_state.health=stream.read_uint16()
            self_state.max_health=stream.read_uint16()

            self_state.boost_def=stream.read_uint8()
            self_state.boost=stream.read_uint16()
            self_state.max_boost=stream.read_uint16()

            if(dirty_action){
                if(has_action)self_state.action=stream.read_float32()
                else self_state.action=undefined
            }

            if(dirty_colors){
                this.app.theme_colors={}
                for(const [k,c] of Object.entries(stream.read_string_dict(()=>stream.read_uint32())))this.app.theme_colors[k]=ColorM.number2hex(c)
            }else if(dirty_full){
                this.app.theme_colors={}
            }
            if(dirty_colors||dirty_full)apply_ui_theme(this.app,this.scene.ui.parent)
            this.active.inventory.decode(stream)
            this.scene.ui.signal("self_state",self_state)
        },
        read_input():InputData{
            const input=this.app.input
            const data:InputData={
                actions:this.active.actions.splice(0),
                alt_use_weapon:false,
                use_weapon:false,
                automatic:false,
                cancel:false,
                distance_to_aim:0,
                interact:false,
                movement:{dir:0,scale:0},
                reload:false,
                rotation:this.rotation,
                swap_guns:false,
            }
            if(this.scene.can_act){
                for(let i=0;i<3;i++){
                    if(input.adown.has(`weapon${i+1}`))data.actions.push({type:InputActionType.set_hand,hand:i})
                }
                for(let i=0;i<7;i++){
                    if(input.adown.has(`use_item${i+1}`)){
                        data.actions.push({type:InputActionType.use_item,slot:i})
                        break
                    }
                }
                const axis=input.axis["movement"]?.old??v2.zero()
                const len=Numeric.clamp(v2.len(axis),0,1)
                const canvas_rect=this.app.renderer.canvas.getBoundingClientRect()
                const cam_s=v2(canvas_rect.width/2,canvas_rect.height/2)
                data.movement={
                    dir:len>0?Math.atan2(axis.y,axis.x):0,
                    scale:len,
                }
                data.rotation=v2.lookTo(cam_s,input.real_mouse_position)
                data.distance_to_aim=Numeric.clamp(v2.distance(cam_s,input.real_mouse_position)/Math.min(cam_s.x,cam_s.y),0,1)
                data.use_weapon=this.active.fire
                data.alt_use_weapon=this.active.fire_alt
                data.interact=input.adown.has("interact")
                data.reload=input.adown.has("reload")
                data.cancel=input.adown.has("cancel")
                data.swap_guns=input.adown.has("swap_guns")
                this.active.mobile?.apply?.(data)
                return data
            }
            this.active.mobile?.apply?.(data)
            return data
            
        },
        release_active(){
            this.app.sounds.set_reverb_level("underground",0,0.3)
            if(this.active)this.active.interaction=undefined
            if(this.active?.below){
                for(const t of this.active.below)t.set_below(false)
                this.active.below.clear()
            }
            if(this.active?.ui){
                for(const m of this.active.ui)this.scene.ui.remove(m)
                this.active.ui=undefined
                this.active.mobile=undefined
                this.app.theme_colors={}
            }

            if(this.active?.f1)this.app.input.listener.off(InputEventType.ActionDown,this.active.f1)
            this.active.f1=undefined
            if(this.active?.f2)this.app.input.listener.off(InputEventType.ActionUp,this.active.f2)
            this.active.f2=undefined
        },
    },
}
