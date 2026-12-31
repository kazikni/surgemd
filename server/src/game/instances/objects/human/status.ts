import { type DamageParams } from "../projectile/projectile.ts";
import { gel_events } from "common/engine/core.ts";
import { type ComponentDef } from "common/scripts/definitions/main/instances.ts";
import { human_events } from "./events.ts";
import { type Human } from "./human.ts";

export interface HumanStatus{
    kills:number
    deaths:number
    damage:number
    damage_taken:number
    score:number
    time_alive:number
}
export function DefaultHumanStatus():HumanStatus{
    return {kills:0,deaths:0,damage:0,damage_taken:0,score:0,time_alive:0}
}

export type StatusHuman<S extends HumanStatus=HumanStatus>=Human&{
    status:S
    add_status(key:keyof S,amount:number):void
}

export function has_status(h?:unknown):h is StatusHuman{
    return (h as StatusHuman|undefined)?.status!==undefined
}

function status_killer(h:Human,params:DamageParams):StatusHuman|undefined{
    if(!params.owner||params.owner.id===h.id)return undefined
    const killer=h.scene.objects.get_object(params.owner.id)
    return has_status(killer)?killer:undefined
}

export function status_human<S extends HumanStatus>(create:()=>S):ComponentDef<StatusHuman<S>>{
    return {
        id_string:"status_human",
        events:{
            [gel_events.bind](){
                this.status=create()
            },
            [human_events.damaged](params:DamageParams,health_damage:number){
                this.add_status("damage_taken",health_damage)
                status_killer(this,params)?.add_status("damage",health_damage)
            },
            [human_events.die](params:DamageParams){
                this.add_status("deaths",1)
                const killer=status_killer(this,params)
                if(!killer||this.scene.mode.is_ally(this,killer))return
                killer.add_status("kills",1)
                killer.add_status("score",this.scene.mode.rules.score.kill)
            },
        },
        methods:{
            add_status(key:keyof S,amount:number){
                const status=this.status as Record<keyof S,unknown>
                const value=status[key]
                if(typeof value==="number")status[key]=value+amount
            },
        },
    }
}
