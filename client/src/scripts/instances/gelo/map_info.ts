import { ColorM, gel_events, Stream, v2, Vec2 } from "common/engine/core.ts";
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

export type CC_MapInfo=GameGELO&{
    zones:MapZone[]
    icons:Record<string,HTMLImageElement>
    minimap_layer:MinimapLayer

    pings:PingInstance[]
    pings_id:Map<number,PingInstance>

    get_icon(name:string,color:number):HTMLImageElement|undefined
    draw_minimap(ctx:CanvasRenderingContext2D,ui:AdditionalInfoUI):void
}

export const cc_map_info:ComponentDef<CC_MapInfo>={
    id_string:"cc_map_info",
    events:{
        [gel_events.bind]:function(){
            this.zones=[]
            this.icons={}
            this.minimap_layer={
                zIndex:20,
                draw:(ctx,ui)=>this.draw_minimap(ctx,ui)
            }

            this.pings=[]
            this.pings_id=new Map()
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
            const [has_pings,has_zones]=stream.read_boolean_group()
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
        },
    },
    methods:{
        get_icon(name:string,color:number){
            const key=`${name}|${color}`
            const icon=this.icons[key]
            if(icon)return icon.complete&&icon.naturalWidth>0?icon:undefined
            const img=new Image()
            this.icons[key]=img
            fetch(`/assets/img/menu/gui/map/${name}.svg`)
                .then((r)=>r.text())
                .then((svg)=>{
                    img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg.replaceAll("var(--image-fill)",ColorM.number2hex(color)))
                })
                .catch(()=>{})
            return undefined
        },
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
                const img=this.get_icon(z.icon,0xffffff)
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
                const img=this.get_icon(p.def.id_string,p.color)
                if(!img)continue
                const size=5*ui.unit
                ctx.drawImage(img,p.position.x-size/2,p.position.y-size/2,size,size)
            }
        },
    }
}
