import { gel_events, type Stream } from "common/engine/core.ts";
import { type ComponentDef } from "common/scripts/definitions/main/instances.ts";
import { DamageReason } from "common/scripts/definitions/utils.ts";
import { encode_feed_message, type FeedMessage, FeedMessageType } from "common/scripts/net/feed.ts";
import { ObjectType } from "common/scripts/others/constants.ts";
import { GELONet, type SimulatedGELO } from "../../main/base.ts";
import { mode_events } from "../../modes/mode_manager.ts";
import { type Human } from "../objects/human/human.ts";
import { has_status } from "../objects/human/status.ts";
import { type DamageParams } from "../objects/projectile/projectile.ts";
import { type SI_GeneralInfo } from "./general_info.ts";

const killer_reasons:DamageReason[]=[DamageReason.Player,DamageReason.Explosion,DamageReason.SideEffect]

export type SI_Feed=SimulatedGELO&{
    messages:FeedMessage[]

    on_die:(h:Human,params:DamageParams)=>void
    on_knocked:(h:Human,params:DamageParams)=>void

    add_message(message:FeedMessage):void
    add_death(type:FeedMessageType,h:Human,params:DamageParams):void
}

export const si_feed:ComponentDef<SI_Feed>={
    id_string:"si_feed",
    events:{
        [gel_events.bind](){
            this.name_id="feed"
            this.net_type=GELONet.General
            this.messages=[]
            this.on_die=(h,params)=>this.add_death(FeedMessageType.Kill,h,params)
            this.on_knocked=(h,params)=>this.add_death(FeedMessageType.Knock,h,params)
        },
        [gel_events.registry](){
            this.scene.mode.signals.on(mode_events.human_die,this.on_die)
            this.scene.mode.signals.on(mode_events.human_knocked,this.on_knocked)
        },
        [gel_events.unregistry](){
            this.scene.mode.signals.off(mode_events.human_die,this.on_die)
            this.scene.mode.signals.off(mode_events.human_knocked,this.on_knocked)
        },
        [gel_events.net_update](){
            this.messages.length=0
        },
        [gel_events.net_encode](stream:Stream,full:boolean){
            stream.write_array(full?[]:this.messages,(m)=>encode_feed_message(stream,m),2)
        },
    },
    methods:{
        add_message(message:FeedMessage){
            this.messages.push(message)
            this.net_dirty=true
        },
        add_death(type:FeedMessageType,h:Human,params:DamageParams){
            const reason=params.reason??DamageReason.Player
            const owner=killer_reasons.includes(reason)?params.owner:undefined
            const killer=owner?.object_type===ObjectType.Human?owner as Human:undefined

            const info=this.scene.gelo.name_id["general_info"] as SI_GeneralInfo|undefined
            for(const o of [h,killer]){
                if(o&&info&&!info.names[o.id])this.scene.mode.update_name(o)
            }
            this.add_message({
                type,
                reason,
                victim:h.id,
                killer:killer?.id,
                kills:has_status(killer)?killer.status.kills:undefined,
                source:params.source?this.app.definitions.game_objects.keysString[params.source.id_string]:undefined,
            })
        },
    }
}
