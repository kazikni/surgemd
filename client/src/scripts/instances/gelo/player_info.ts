import { ColorM, gel_events, Stream, v2, v2m, Vec2 } from "common/engine/core.ts";
import { type ComponentDef } from "common/scripts/definitions/main/instances.ts";
import { PingDef, type MapZone } from "common/scripts/definitions/loadout/pings.ts";
import { GameGELO } from "../gel.ts";
import { type AdditionalInfoUI, type MinimapLayer } from "../../ui/additional_info.ts";
import { Sprite2D } from "common/engine/web.ts";
import { zIndexes } from "common/scripts/others/constants.ts";

export interface PingInstance{
    def:PingDef
    position:Vec2
    color:number
    id:number

    pulse:number

    destroyed:boolean
    lifetime?:number
    sprite?:Sprite2D
}

export interface VisiblePlayerInstance{
    id:number
    position:Vec2
    visual_position:Vec2
    color:number
    icon:number|string
    icon_scale:number
    dead:boolean
    knocked:boolean
}

export type CC_PlayerInfo=GameGELO&{
    players:Map<number,VisiblePlayerInstance>

    zones:MapZone[]
    minimap_layer:MinimapLayer

    pings:PingInstance[]
    pings_id:Map<number,PingInstance>

    draw_minimap(ctx:CanvasRenderingContext2D,ui:AdditionalInfoUI):void
}

export const cc_player_info:ComponentDef<CC_PlayerInfo>={
    id_string:"cc_player_info",
    events:{
        [gel_events.bind]:function(){
            this.zones=[]
            this.minimap_layer={
                zIndex:20,
                draw:(ctx,ui)=>this.draw_minimap(ctx,ui)
            }

            this.pings=[]
            this.pings_id=new Map()
            this.players=new Map()
        },
        [gel_events.registry](){
            this.scene.additional_info?.add_layer(this.minimap_layer)
        },
        [gel_events.unregistry](){
            this.scene.additional_info?.remove_layer(this.minimap_layer)
            for(const p of this.pings){
                p.sprite?.destroy?.()
            }
        },
        [gel_events.tick](dt:number){
            for(const p of this.players.values()){
                if(this.scene.global_interpolation!==undefined)v2m.lerp(p.visual_position,p.position,this.scene.global_interpolation)
                else p.visual_position=p.position
            }
            for(let i=0;i<this.pings.length;i++){
                const ping=this.pings[i]
                if(ping.pulse<100)ping.pulse+=dt*(ping.def.pulse?.duration??5)
                if(ping.lifetime!==undefined){
                    ping.lifetime-=dt
                    if(ping.lifetime<=0)ping.destroyed=true
                }
                if(this.pings[i].destroyed){
                    if(this.pings_id.has(this.pings[i].id))this.pings_id.delete(this.pings[i].id)
                    this.pings[i].sprite?.destroy?.()
                    this.pings.splice(i,1)
                    i--
                }
            }
        },
        [gel_events.net_decode](stream:Stream){
            const [has_pings,has_zones,has_players]=stream.read_boolean_group()
            if(has_pings){
                stream.read_array(()=>{
                    const def=this.app.definitions.pings.getFromNumber(stream.read_uint16())
                    const position=stream.read_pos2()
                    const color=stream.read_uint32()
                    const id=stream.read_id()

                    const instance:PingInstance={
                        def,
                        position,
                        color,
                        id,

                        pulse:0,
                        destroyed:false
                    }
                    if(def.lifetime!==undefined)instance.lifetime=def.lifetime
                    if(id!==0){
                        const old=this.pings_id.get(id)
                        if(old){
                            old.destroyed=true
                            const idx=this.pings.indexOf(old)
                            if(idx!==-1)this.pings.splice(idx,1)
                            old.sprite?.destroy?.()
                        }
                        this.pings_id.set(id,instance)
                    }
                    if(instance.def.world_version){
                        instance.sprite=new Sprite2D()
                        instance.sprite.set_frame({
                            image:`${instance.def.id_string}_world`,
                            tint:instance.color,
                            scale:1.6,
                            hotspot:v2.half_one,
                            position:instance.position,
                            zIndex:zIndexes.PingWorld,
                        },this.app.resources)
                        instance.sprite.propertys={"all_layers":true}
                        this.scene.camera.add_object(instance.sprite)
                    }

                    this.scene.app.sounds.play(this.scene.app.resources.get_sound(`${def.id_string}_audio`))
                    this.pings.push(instance)
                })
            }
            if(has_zones){
                this.zones=stream.read_array(()=>{
                    const [has_icon]=stream.read_boolean_group()
                    return {
                        id:stream.read_id(),
                        position:stream.read_pos2(),
                        radius:stream.read_float32(),
                        color:stream.read_uint32(),
                        icon:has_icon?stream.read_string():undefined
                    }
                })
            }
            const alive=new Set<number>()
            if(has_players){
                stream.read_array(()=>{
                    const [dead,knocked,has_icon,has_scale]=stream.read_boolean_group()
                    const id=stream.read_id()
                    const position=stream.read_pos2()
                    const color=stream.read_uint32()
                    const icon=has_icon?stream.read_uint8():"normal"
                    const icon_scale=has_scale?stream.read_float32():1
                    alive.add(id)
                    const old=this.players.get(id)
                    if(old){
                        Object.assign(old,{position,color,icon,icon_scale,dead,knocked})
                        return
                    }
                    this.players.set(id,{id,position,visual_position:v2.clone(position),color,icon,icon_scale,dead,knocked})
                },2)
            }
            for(const id of this.players.keys())if(!alive.has(id))this.players.delete(id)
        },
    },
    methods:{
        draw_minimap(ctx:CanvasRenderingContext2D,ui:AdditionalInfoUI){
            for(const z of this.zones){
                const color=ColorM.number2hex(z.color)
                ctx.beginPath()
                ctx.arc(z.position.x,z.position.y,z.radius,0,Math.PI*2)
                ctx.fillStyle=color+"99"
                ctx.strokeStyle=color
                ctx.lineWidth=0.6*ui.unit
                ctx.fill()
                ctx.stroke()
                if(!z.icon)continue
                const img=this.scene.additional_info!.get_icon(z.icon,0xffffff)
                if(!img)continue
                const size=5*ui.unit
                ctx.drawImage(img,z.position.x-size/2,z.position.y-size/2,size,size)
            }
            for(const p of this.pings){
                if(p.pulse<100){
                    ctx.globalAlpha=1-p.pulse/100
                    ctx.beginPath()
                    ctx.arc(p.position.x,p.position.y,p.pulse*2.5,0,Math.PI*2)
                    ctx.strokeStyle=ColorM.number2hex(p.color)
                    ctx.lineWidth=0.6*ui.unit
                    ctx.stroke()
                    ctx.globalAlpha=1
                }
                const img=this.scene.additional_info!.get_icon(p.def.id_string,p.color)
                if(!img)continue
                const size=5*ui.unit
                ctx.drawImage(img,p.position.x-size/2,p.position.y-size/2,size,size)
            }
            for(const p of this.players.values()){
                const icon=p.dead?"dead":p.knocked?"downed":p.icon
                const img=this.scene.additional_info!.get_icon(icon,p.color)
                if(!img)continue
                const scale=0.1*p.icon_scale*ui.unit
                const w=img.naturalWidth*scale
                const h=img.naturalHeight*scale
                ctx.drawImage(img,p.visual_position.x-w/2,p.visual_position.y-h/2,w,h)
            }
        },
    }
}
