import { ColorM, gel_events, Stream, v2, v2m } from "common/engine/core.ts";
import { type ComponentDef } from "common/scripts/definitions/main/instances.ts";
import { type MapZone } from "common/scripts/definitions/loadout/pings.ts";
import { GameGELO } from "../gel.ts";
import { type AdditionalInfoUI, type MinimapLayer } from "../../ui/additional_info.ts";
import { BadgeDef } from "common/scripts/definitions/loadout/badges.ts";

export type CC_GeneralInfo=GameGELO&{
    names:Map<number,{name:string,badge:BadgeDef}>

    zones:MapZone[]
    minimap_layer:MinimapLayer

    draw_minimap(ctx:CanvasRenderingContext2D,ui:AdditionalInfoUI):void
}

export const cc_general_info:ComponentDef<CC_GeneralInfo>={
    id_string:"cc_general_info",
    events:{
        [gel_events.bind]:function(){
            this.name_id="general_info"
            this.names=new Map()
            this.zones=[]
            this.minimap_layer={
                zIndex:2,
                draw:(ctx,ui)=>this.draw_minimap(ctx,ui)
            }
        },
        [gel_events.registry](){
            this.scene.ui?.additional_info?.add_layer(this.minimap_layer)
        },
        [gel_events.unregistry](){
            this.scene.ui?.additional_info?.remove_layer(this.minimap_layer)
        },
        [gel_events.net_decode](stream:Stream){
            const [has_names,has_zones]=stream.read_boolean_group()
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
                const img=this.scene.ui!.additional_info!.get_icon(z.icon,0xffffff)
                if(!img)continue
                const size=5*ui.unit
                ctx.drawImage(img,z.position.x-size/2,z.position.y-size/2,size,size)
            }
        },
    }
}
