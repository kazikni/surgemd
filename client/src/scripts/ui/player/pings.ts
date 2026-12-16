import { ColorM } from "common/engine/core.ts";
import { type PingDef } from "common/scripts/definitions/loadout/pings.ts";
import { HumanUIModule } from "./human_ui.ts";
import { type SelfStateUpdate } from "../../instances/objects/human/active_human.ts";
import { type AdditionalInfoUI, type MinimapLayer } from "../additional_info.ts";
import { Ping } from "../../instances/objects/ping.ts";

export class PingsUI extends HumanUIModule{
    icons:Record<string,HTMLImageElement>={}
    layer:MinimapLayer={
        zIndex:2,
        draw:(ctx,ui)=>this.draw_minimap(ctx,ui)
    }

    on_init(){}
    override on_activate(){
        this.human?.scene.additional_info?.add_layer(this.layer)
    }
    override on_deactivate(){
        this.human?.scene.additional_info?.remove_layer(this.layer)
    }
    on_destroy(){
        this.on_deactivate()
        this.on_clear()
    }
    on_clear(){
        if(!this.human)return
        for(const p of Array.from(this.human.scene.pings.values()))p.destroy()
    }
    on_signal(signal:string,content:SelfStateUpdate){
        if(signal!=="self_state"||content.human!==this.human)return
        for(const p of content.pings)Ping.spawn(this.human.scene,this.human.layer,p)
    }
    on_update(_dt:number){}

    get_icon(def:PingDef,color:number):HTMLImageElement|undefined{
        const key=`${def.id_string}|${color}`
        const icon=this.icons[key]
        if(icon)return icon.complete&&icon.naturalWidth>0?icon:undefined
        const img=new Image()
        this.icons[key]=img
        fetch(`/assets/img/menu/gui/map/${def.id_string}.svg`)
            .then((r)=>r.text())
            .then((svg)=>{
                img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg.replaceAll("var(--image-fill)",ColorM.number2hex(color)))
            })
            .catch(()=>{})
        return undefined
    }
    draw_minimap(ctx:CanvasRenderingContext2D,ui:AdditionalInfoUI){
        if(!this.human)return
        for(const p of this.human.scene.pings.values()){
            if(p.pulse<100){
                ctx.globalAlpha=1-p.pulse/100
                ctx.beginPath()
                ctx.arc(p.position.x,p.position.y,p.pulse*2.5,0,Math.PI*2)
                ctx.strokeStyle=ColorM.number2hex(p.color)
                ctx.lineWidth=0.6*ui.unit
                ctx.stroke()
                ctx.globalAlpha=1
            }
            const img=this.get_icon(p.def,p.color)
            if(!img)continue
            const size=6*ui.unit
            ctx.drawImage(img,p.position.x-size/2,p.position.y-size/2,size,size)
        }
    }
}
