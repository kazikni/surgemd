import { HideElement, ShowElement, UIModule } from "common/engine/web.ts";
import { type DamageSourceDef } from "common/scripts/definitions/game_defs.ts";
import { DamageReason, GameObjectDefinitionType } from "common/scripts/definitions/utils.ts";
import { type FeedMessage, FeedMessageType } from "common/scripts/net/feed.ts";
import { type GameScene } from "../instances/gel.ts";
import { type CC_GeneralInfo } from "../instances/gelo/general_info.ts";
import { type CC_PlayerInfo } from "../instances/gelo/player_info.ts";
import { type Application } from "../main/app.ts";
import { type GameSceneUI } from "./manager.ts";

const ReasonKeys:Record<DamageReason,string>={
    [DamageReason.Player]:"generic",
    [DamageReason.Explosion]:"explosion",
    [DamageReason.DeadZone]:"deadzone",
    [DamageReason.SideEffect]:"side-effect",
    [DamageReason.Abstinence]:"abstinence",
    [DamageReason.Disconnect]:"disconnect",
    [DamageReason.Bleend]:"bleend",
}

export class FeedUI extends UIModule<Application>{
    declare root:GameSceneUI
    container!:HTMLDivElement
    limit!:HTMLDivElement

    lifetime:number=4
    messages:{element:HTMLDivElement,time:number}[]=[]

    constructor(public scene:GameScene){
        super()
    }
    on_init(){
        this.limit=document.querySelector("#top-info-container") as HTMLDivElement
        this.container=document.createElement("div")
        this.container.id="feed-container"
        this.root.additional_info.add_item("side",this.container)
        this.on_clear()
    }

    source_name(id?:number):string|undefined{
        const def=this.app.definitions.game_objects.valueNumber[id??0] as DamageSourceDef|undefined
        if(!def)return undefined
        const group=def.def_type===GameObjectDefinitionType.item?"items":"objects"
        return this.app.translation.get(def.tname??`${group}.${def.id_string}`,{},def.name??def.id_string)
    }
    message_text(m:FeedMessage):string|undefined{
        const names=(this.scene.gelo.name_id["general_info"] as CC_GeneralInfo|undefined)?.names
        const victim=names?.get(m.victim)?.name_html
        if(victim===undefined)return undefined
        const killer=names!.get(m.killer??0)?.name_html
        const source=this.source_name(m.source)
        const knock=m.type===FeedMessageType.Knock

        if(killer!==undefined){
            const key=source===undefined?"by":m.reason===DamageReason.Explosion&&!knock?"explosion":"player"
            return this.app.translation.get(`feed.${knock?"down":"kill"}.${key}`,{player1:killer,player2:victim,source:source??""})
        }
        const key=m.reason===DamageReason.Explosion&&source===undefined?"generic":ReasonKeys[m.reason]
        return this.app.translation.get(`feed.${knock?"down":"death"}.${key}`,{player:victim,source:source??""})
    }
    message_class(m:FeedMessage):string|undefined{
        const info=this.scene.gelo.name_id["player_info"] as CC_PlayerInfo|undefined
        if(info?.is_ally(m.victim))return "feed-message-negative"
        if(m.killer!==undefined&&info?.is_ally(m.killer))return "feed-message-good"
        return undefined
    }

    add_message(m:FeedMessage){
        const text=this.message_text(m)
        if(text===undefined)return
        const element=document.createElement("div")
        element.classList.add("feed-message")
        const cls=this.message_class(m)
        if(cls)element.classList.add(cls)
        element.innerHTML=text
        this.container.appendChild(element)
        this.messages.push({element,time:this.lifetime})
        ShowElement(this.container)
    }
    remove_oldest(){
        this.messages.shift()?.element.remove()
        if(this.messages.length===0)HideElement(this.container)
    }

    on_signal(signal:string,content:unknown){
        if(signal==="feed_message")this.add_message(content as FeedMessage)
        else if(signal==="close")this.on_clear()
    }
    on_update(dt:number){
        if(this.messages.length===0)return
        for(const m of this.messages)m.time-=dt
        while(this.messages.length>0&&this.messages[0].time<=0)this.remove_oldest()
        while(this.messages.length>1&&this.container.offsetHeight>this.limit.offsetHeight)this.remove_oldest()
    }
    on_clear(){
        this.messages.length=0
        this.container.innerHTML=""
        HideElement(this.container)
    }
    on_destroy(){
        this.root.additional_info.remove_item(this.container)
    }
}
